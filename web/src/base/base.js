/* novel.global, the base.
   One question on the ground: what have you noticed? A photograph and a line, where and when it was, the few facts that matter
   about it now, the few things it connects to, and a receipt printed or queued at a solar thermal printer.
   Plain script for old phones: no map library, no framework, no optional chaining. Packs are added, never required:
   TERRAIN (imagery tiles), FIELD (base-db.json: the field list, the outlook, the case studies), the STUDIO (the full build). */
(function () {
'use strict';
var B = window.BASE || {};
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
var store = {
  get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
var MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
var M = new Date().getMonth();
var API = '/api';
var PACKS = store.get('da.base.packs', { terrain: !(navigator.connection && navigator.connection.saveData), field: true });
var NOTES = store.get('da.base.notes', []);           /* what was noticed here, newest first */
var OUTBOX = store.get('da.base.outbox', []);
var SHARED = [];                                       /* what others noticed, once approved */
var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
var when = function (t) { var d = new Date(t); return pad2(d.getDate()) + ' ' + MON[d.getMonth()] + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
var ll = function (lat, lng) { return Math.abs(lat).toFixed(4) + (lat < 0 ? 'S' : 'N') + ' ' + Math.abs(lng).toFixed(4) + (lng < 0 ? 'W' : 'E'); };
function toast(t) { var el = document.createElement('div'); el.className = 'toast'; el.textContent = t; document.body.appendChild(el); setTimeout(function () { el.remove(); }, 2600); }
/* anything made can be taken away, never by one stray touch: the first touch asks (✓), the second does it; then, for a few
   seconds, ↶ puts it back */
function sureTap(btn, fn) {
  btn.addEventListener('click', function (e) { e.stopPropagation(); if (btn.classList.contains('sure')) { clearTimeout(btn.__t); btn.classList.remove('sure'); btn.innerHTML = btn.__h; fn(); return; }
    btn.__h = btn.innerHTML; btn.classList.add('sure'); btn.textContent = '✓'; btn.__t = setTimeout(function () { btn.classList.remove('sure'); btn.innerHTML = btn.__h; }, 3000); });
}
function undoToast(restore) {
  $$('.toast.undo').forEach(function (t) { t.remove(); });
  var el = document.createElement('button'); el.className = 'toast undo'; el.setAttribute('aria-label', 'Put it back'); el.title = 'Put it back'; el.textContent = '↶'; document.body.appendChild(el);
  var t = setTimeout(function () { el.remove(); }, 6000); el.addEventListener('click', function () { clearTimeout(t); el.remove(); restore(); });
}
function saveNotes() { while (NOTES.length > 40) NOTES.pop(); if (!store.set('da.base.notes', NOTES)) { NOTES.forEach(function (n, i) { if (i > 8) n.thumb = ''; }); store.set('da.base.notes', NOTES); } }

/* ───────── the glitch: a line arrives through the signs of the old phone network, then holds still ───────── */
var PHREAK = '0123456789*#ABCD/\\|=+:.';
function glitch(el, text, ms) {
  if (!el) return; ms = ms || 520;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = text; return; }
  var f = 0, frames = Math.max(1, Math.round(ms / 16.7));
  (function step() {
    var k = Math.min(1, ++f / frames); var n = Math.floor(text.length * k); var s = text.slice(0, n);
    for (var i = n; i < text.length; i++) s += text[i] === ' ' ? ' ' : PHREAK[(Math.random() * PHREAK.length) | 0];
    el.textContent = s; if (k < 1) requestAnimationFrame(step);
  })();
}
/* 2600 in the search: the tone that once opened a trunk line */
function whistle() {
  try { var A = window.AudioContext || window.webkitAudioContext; var a = new A(); var o = a.createOscillator(); var g = a.createGain(); o.frequency.value = 2600; g.gain.value = 0.06; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.45); } catch (e) { /* silent */ }
}

/* ───────── the ground: imagery tiles in greys, panned by hand. No WebGL ───────── */
var map = { z: 15, lat: B.centre ? B.centre[0] : -37.7690, lng: B.centre ? B.centre[1] : 144.9630, w: innerWidth, h: innerHeight, tiles: {} };
var TS = 256;
var wx = function (lng, z) { return (lng + 180) / 360 * TS * Math.pow(2, z); };
var wy = function (lat, z) { var s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TS * Math.pow(2, z); };
var ux = function (x, z) { return x / (TS * Math.pow(2, z)) * 360 - 180; };
var uy = function (y, z) { var n = Math.PI - 2 * Math.PI * y / (TS * Math.pow(2, z)); return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };
function px(lat, lng) { return [wx(lng, map.z) - wx(map.lng, map.z) + map.w / 2, wy(lat, map.z) - wy(map.lat, map.z) + map.h / 2]; }
function at(x, y) { return { lat: uy(wy(map.lat, map.z) + y - map.h / 2, map.z), lng: ux(wx(map.lng, map.z) + x - map.w / 2, map.z) }; }
var tilesEl = $('#tiles'), netEl = $('#net'), terrain = $('#terrain');
var shown = function () { var c = document.body.classList; return c.contains('mapmode') || c.contains('half') || !!net.wish; };
function drawTiles() {
  if (!PACKS.terrain || !B.imagery) { tilesEl.innerHTML = ''; map.tiles = {}; terrain.style.background = ''; return; }
  terrain.style.background = '';
  var z = map.z, cx = wx(map.lng, z), cy = wy(map.lat, z), n = Math.pow(2, z);
  var x0 = Math.floor((cx - map.w / 2) / TS), x1 = Math.floor((cx + map.w / 2) / TS), y0 = Math.floor((cy - map.h / 2) / TS), y1 = Math.floor((cy + map.h / 2) / TS);
  var keep = {};
  for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) {
    if (y < 0 || y >= n) continue; var xx = ((x % n) + n) % n; var k = z + '/' + xx + '/' + y; keep[k] = 1;
    var im = map.tiles[k];
    if (!im) { im = new Image(); im.alt = ''; im.decoding = 'async'; im.src = B.imagery.replace('{z}', z).replace('{x}', xx).replace('{y}', y); im.onerror = function () { this.style.visibility = 'hidden'; }; map.tiles[k] = im; tilesEl.appendChild(im); }
    im.style.transform = 'translate(' + Math.round(x * TS - cx + map.w / 2) + 'px,' + Math.round(y * TS - cy + map.h / 2) + 'px)';
  }
  for (var key in map.tiles) if (!keep[key]) { map.tiles[key].remove(); delete map.tiles[key]; }
}
var frame = 0;
function render() { if (frame) return; frame = requestAnimationFrame(function () { frame = 0; drawTiles(); drawNet(); }); }
/* centred in what the sheet leaves open: above it on a phone, left of it on a wide screen */
function focusOn(lat, lng, z) {
  if (z) map.z = Math.max(11, Math.min(B.maxzoom || 19, z));
  var cx = wx(lng, map.z), cy = wy(lat, map.z);
  if (innerWidth >= 760) cx += 220; else cy += map.h * 0.3;
  map.lat = uy(cy, map.z); map.lng = ux(cx, map.z); render();
}
function moveTo(lat, lng, z) { map.lat = lat; map.lng = lng; if (z) map.z = Math.max(11, Math.min(B.maxzoom || 19, z)); render(); }
function zoomBy(d, x, y) {
  var z = Math.max(11, Math.min(B.maxzoom || 19, map.z + d)); if (z === map.z) return;
  var p = at(x == null ? map.w / 2 : x, y == null ? map.h / 2 : y);
  map.z = z; var q = px(p.lat, p.lng); var c = at(map.w / 2 + q[0] - (x == null ? map.w / 2 : x), map.h / 2 + q[1] - (y == null ? map.h / 2 : y)); map.lat = c.lat; map.lng = c.lng; render();
}
(function pan() {
  var pts = {}, start = null, moved = 0, pinch = 0;
  terrain.addEventListener('pointerdown', function (e) {
    pts[e.pointerId] = [e.clientX, e.clientY]; try { terrain.setPointerCapture(e.pointerId); } catch (er) { /* fine */ }
    var ids = Object.keys(pts); if (ids.length === 1) { start = { x: e.clientX, y: e.clientY, lat: map.lat, lng: map.lng }; moved = 0; terrain.classList.add('drag'); }
    if (ids.length === 2) { var a = pts[ids[0]], b = pts[ids[1]]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  terrain.addEventListener('pointermove', function (e) {
    if (!pts[e.pointerId]) return; pts[e.pointerId] = [e.clientX, e.clientY]; var ids = Object.keys(pts);
    if (ids.length === 2 && pinch) { var a = pts[ids[0]], b = pts[ids[1]]; var d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d / pinch > 1.6) { zoomBy(1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; } else if (d / pinch < 0.62) { zoomBy(-1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; } moved = 99; return; }
    if (!start) return; var dx = e.clientX - start.x, dy = e.clientY - start.y; moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
    map.lat = uy(wy(start.lat, map.z) - dy, map.z); map.lng = ux(wx(start.lng, map.z) - dx, map.z); render();
  });
  var up = function (e) {
    var tapped = start && moved < 6 && Object.keys(pts).length === 1; delete pts[e.pointerId];
    if (!Object.keys(pts).length) { start = null; pinch = 0; terrain.classList.remove('drag'); }
    if (tapped && e.type === 'pointerup') onTap(e.clientX, e.clientY); else if (moved > 6 && net.live) moreLive();
  };
  terrain.addEventListener('pointerup', up); terrain.addEventListener('pointercancel', up);
  terrain.addEventListener('wheel', function (e) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1 : -1, e.clientX, e.clientY); }, { passive: false });
  terrain.addEventListener('dblclick', function (e) { zoomBy(1, e.clientX, e.clientY); });
})();
addEventListener('resize', function () { map.w = innerWidth; map.h = innerHeight; render(); });

/* ───────── the net: knots where things were noticed, lines where they connect, as a stick chart lays sticks between islands.
   Each knot trails a dotted line under it, the way a bark painting hangs its threads. Lines draw in; a new knot falls into place ───────── */
var net = { focus: null, links: [], all: false, fresh: null };
function svg(tag, a) { var el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in a) el.setAttribute(k, a[k]); return el; }
function arc(p, q, bend) { var mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; var dx = q[0] - p[0], dy = q[1] - p[1]; var k = bend == null ? 0.18 : bend; return 'M' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + 'Q' + (mx - dy * k).toFixed(1) + ' ' + (my + dx * k).toFixed(1) + ' ' + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }
/* ───────── the web of noticing. Nothing is tied until it is looked at. Every cell is a dot in the earth tone of its kind; each one
   opened is kept (WEB), and the web is built from them, every mark for a reason:
   - a trail stick from each cell opened to the next: the way attention went
   - a kin stick, bowed, between cells opened of the same life (in the order seen), or to the nearest of the same kind: a relation found
   - a lashing where three or more sticks meet: a story gathering
   - a jellyfish over three or more opened of one life: a gathering attended, its dome growing with each one
   - a swell through a collection's cells in the order they were seen: the shape of a set added, kept until taken off
   - the sightings revealed beside one's own noticing, tied to it: what is near it now
   New sticks draw themselves in; every mark says what it is when pointed at ───────── */
var TONE = { bird: '#C9A15A', parrot: '#C4643A', waterbird: '#8A9690', owl: '#7A5A3C', raptor: '#9A4E2C', macropod: '#B07B4F', possum: '#8B6B4E', flyingfox: '#6E4B3A', bat: '#5C4636', rodent: '#9C8669', fox: '#B5562B', cat: '#8E8172', dog: '#8E8172', rabbit: '#A89A86', lizard: '#8C8A4E', snake: '#6F6A3A', turtle: '#5E6B4A', frog: '#6E7F45', butterfly: '#D2B48C', moth: '#BFA98A', bee: '#D9A441', wasp: '#C08A2E', fly: '#9A8F7A', beetle: '#6B5038', bug: '#7D5F3B', spider: '#5B4A3F', plant: '#7D8B5A', fungus: '#B9A58C' };
var toneOf = function (n) { return TONE[gOf(n)] || '#A89A86'; };
var WEB = store.get('da.base.web', null); if (!WEB || !WEB.seq) WEB = { nodes: {}, seq: [], sets: [] };
var webFresh = {};
/* one's own path (every cell opened, in order) is a constellation like the sets: shown or hidden, cleared with a check */
var pathOn = function () { return WEB.path !== false; };
/* where a sighting really was: iNaturalist moves an obscured one (a threatened life, a private record) up to some 20 km at random,
   which puts land birds out in the bay. Those, and any placed only roughly, are left off */
var placedWell = function (o) { return !o.obscured && o.geoprivacy !== 'obscured' && o.taxon_geoprivacy !== 'obscured' && o.geoprivacy !== 'private' && !(o.positional_accuracy > 500); };
/* fours of a life, in the order they were opened: each four is one irukandji */
function irukandji(nodes) {
  var at = {}; WEB.seq.forEach(function (id, i) { if (at[id] == null) at[id] = i; });
  var by = {}; nodes.forEach(function (n) { if (n.cn) (by[n.cn] = by[n.cn] || []).push(n); });
  var out = []; Object.keys(by).forEach(function (k) { var l = by[k].sort(function (a, b) { return (at[a.id] || 0) - (at[b.id] || 0); }); for (var i = 0; i + 4 <= l.length; i += 4) out.push({ t: k, ns: l.slice(i, i + 4) }); });
  return out;
}
function saveWeb() { if (WEB.seq.length > 160) { WEB.seq = WEB.seq.slice(-160); var keep = {}; WEB.seq.forEach(function (id) { keep[id] = WEB.nodes[id]; }); WEB.sets.forEach(function (s) { (s.pts || []).forEach(function (p) { if (WEB.nodes[p.id]) keep[p.id] = WEB.nodes[p.id]; }); }); WEB.nodes = keep; } store.set('da.base.web', WEB); if (typeof remember === 'function' && SONG) remember(); if (AC) droneSync(); }
/* a cell opened: kept, and tied to the one opened before it */
function attend(n) {
  if (!n || !isFinite(n.lat) || !isFinite(n.lng) || WEB.rec === false) return;
  WEB.nodes[n.id] = { id: n.id, at: n.at || Date.now(), lat: +n.lat, lng: +n.lng, cn: n.cn || '', sp: n.sp || '', g: gOf(n), mine: !!n.mine, say: n.say || '', thumb: n.thumb || n.photoURL || '' };
  var last = WEB.seq[WEB.seq.length - 1]; if (last === n.id) return;
  WEB.seq.push(n.id); if (last) { webFresh[last + '>' + n.id] = Date.now(); if (WEB.nodes[last] && pathOn()) { ac(); glide(WEB.nodes[last], WEB.nodes[n.id]); } } saveWeb(); render();
}
var webSets = function () { return WEB.sets || []; };
function inSets(id) { return webSets().some(function (s) { return s.ids.indexOf(id) >= 0; }); }
/* what the web ties: [a, b, kind, why] by id, each pair once */
function webEdges() {
  var E = [], seenPair = {}, add = function (a, b, k, why) { if (!a || !b || a === b) return; var key = a < b ? a + '|' + b : b + '|' + a; if (seenPair[key]) return; seenPair[key] = 1; E.push([a, b, k, why]); };
  var N = WEB.nodes, q = WEB.seq;
  for (var i = 1; i < q.length; i++) if (N[q[i - 1]] && N[q[i]]) add(q[i - 1], q[i], 'trail', 'opened ' + nameOf(N[q[i - 1]]) + ', then ' + nameOf(N[q[i]]));
  var ids = Object.keys(N), byLife = {}; ids.forEach(function (id) { var n = N[id]; if (n.cn) (byLife[n.cn] = byLife[n.cn] || []).push(n); });
  Object.keys(byLife).forEach(function (k) { var l = byLife[k].sort(function (a, b) { return a.at - b.at; }); for (var j = 1; j < l.length; j++) add(l[j - 1].id, l[j].id, 'kin', 'both ' + k); });
  ids.forEach(function (id) { var a = N[id], best = null, bd = 1e9; ids.forEach(function (o) { var b = N[o]; if (o === id || b.g !== a.g || (a.cn && a.cn === b.cn)) return; var d = dist(a, b); if (d < bd) { bd = d; best = b; } }); if (best && bd < 4000) add(a.id, best.id, 'kind', 'both ' + lower(KINDS[a.g] || a.g) + ' · ' + far(Math.round(bd))); });
  return E;
}
function visible() {
  var l = net.all ? NOTES.concat(SHARED, net.live ? LIVE : []) : NOTES;
  if (net.all && webSets().length) l = l.filter(function (n) { return inSets(n.id) || (pathOn() && WEB.nodes[n.id]); });
  return l;
}
var hits = { knots: [], sticks: [], jellies: [] };
var nameOf = function (n) { return n.cn || n.say || n.code || '·'; };
function drawNet() {
  while (netEl.firstChild) netEl.removeChild(netEl.firstChild); hits = { knots: [], sticks: [], jellies: [] }; if (!shown()) return;
  if (ME && isFinite(ME.lat)) { var mp = px(ME.lat, ME.lng), mr = Math.max(8, ME.acc / (156543 * Math.cos(ME.lat * Math.PI / 180) / Math.pow(2, map.z))); netEl.appendChild(svg('circle', { cx: mp[0], cy: mp[1], r: Math.min(mr, 120), 'class': 'me-acc' })); netEl.appendChild(svg('circle', { cx: mp[0], cy: mp[1], r: 5, 'class': 'me-dot' })); }
  if (net.wish) { drawWish(); return; }
  var onScreen = function (n) { if (!isFinite(n.lat) || !isFinite(n.lng)) return false; var p = px(n.lat, n.lng); return p[0] > -200 && p[1] > -200 && p[0] < map.w + 200 && p[1] < map.h + 200; };
  var list = visible().filter(onScreen), byId = {}; list.forEach(function (n) { byId[n.id] = n; });
  var bring = function (n) { if (n && isFinite(n.lat) && !byId[n.id]) { list.push(n); byId[n.id] = n; } };
  bring(net.focus); if (net.focus) net.links.forEach(bring);
  if (net.all) { if (pathOn()) Object.keys(WEB.nodes).forEach(function (id) { bring(WEB.nodes[id]); }); webSets().forEach(function (s) { (s.pts || []).forEach(bring); }); }
  if (!list.length) return;
  var g = svg('g', {}), P = function (n) { return px(n.lat, n.lng); }, now = Date.now(), degs = {}; netEl.appendChild(g);
  var stick = function (a, b, cls, bow, why) {
    var p = P(a), q = P(b), dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, o = cls === 'trail' ? 7 : 0;
    var p2 = [p[0] - dx / L * o, p[1] - dy / L * o], q2 = [q[0] + dx / L * o, q[1] + dy / L * o];
    var el = svg('path', { d: arc(p2, q2, bow), 'class': 'w ' + cls }), key = a.id + '>' + b.id, fresh = webFresh[key] || webFresh[b.id + '>' + a.id];
    if (fresh && now - fresh < 2500) { el.setAttribute('class', 'w ' + cls + ' draw'); el.style.setProperty('--len', Math.ceil(L + 2 * o)); }
    g.appendChild(el); hits.sticks.push({ a: p, b: q, na: a, nb: b, why: why }); degs[a.id] = (degs[a.id] || 0) + 1; degs[b.id] = (degs[b.id] || 0) + 1;
  };
  /* the sets: a swell through each one's cells, in the order seen */
  if (net.all) webSets().forEach(function (s) {
    var pts = (s.pts || []).filter(onScreen).sort(function (a, b) { return a.at - b.at; }).map(P); if (pts.length < 2) return;
    var d = 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L');
    g.appendChild(svg('path', { d: d, 'class': 'w swell' })); for (var j = 1; j < pts.length; j++) hits.sticks.push({ a: pts[j - 1], b: pts[j], why: '≈ ' + s.t + ' · ' + s.ids.length });
  });
  /* the web: trail, kin and kind, from what was opened */
  if (net.all && pathOn()) webEdges().forEach(function (e) { var a = WEB.nodes[e[0]], b = WEB.nodes[e[1]]; if (a && b && (onScreen(a) || onScreen(b))) stick(a, b, e[2], e[2] === 'trail' ? 0 : e[2] === 'kin' ? 0.22 : 0.12, e[3]); });
  /* what is near one's own noticing now, tied to it */
  if (net.focus) net.links.forEach(function (o) { if (isFinite(o.lat)) stick(net.focus, o, 'near', 0.18, 'near ' + nameOf(net.focus) + ' now: ' + nameOf(o) + (o.d ? ' · ' + far(o.d) : '')); });
  /* the irukandji: every four cells opened of one life (in the order opened) gather under a small box-shaped bell with four
     tentacles, one to each; its size is how far apart the four are. Never more than four tentacles */
  if (net.all) irukandji(pathOn() ? Object.keys(WEB.nodes).map(function (id) { return WEB.nodes[id]; }).filter(onScreen) : []).slice(0, 6).forEach(function (J) {
    var pp = J.ns.map(P), xs = pp.map(function (p) { return p[0]; }), ys = pp.map(function (p) { return p[1]; }), spread = Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys));
    var cx = xs.reduce(function (a, b) { return a + b; }, 0) / 4, r = Math.max(12, Math.min(46, spread * 0.22)), base = Math.max(40 + r * 1.3, Math.min.apply(null, ys) - 22);
    var jg = svg('g', { 'class': 'jelly' }); g.appendChild(jg); jg.style.setProperty('--tone', toneOf(J.ns[0]));
    jg.appendChild(svg('path', { 'class': 'dome', d: 'M' + (cx - r) + ' ' + base + 'C' + (cx - r) + ' ' + (base - r * 1.45) + ' ' + (cx + r) + ' ' + (base - r * 1.45) + ' ' + (cx + r) + ' ' + base + 'Z' }));
    jg.appendChild(svg('path', { 'class': 'dome-dots', d: 'M' + (cx - r * 0.6) + ' ' + (base - r * 0.45) + 'C' + (cx - r * 0.6) + ' ' + (base - r * 1.1) + ' ' + (cx + r * 0.6) + ' ' + (base - r * 1.1) + ' ' + (cx + r * 0.6) + ' ' + (base - r * 0.45) }));
    pp.slice().sort(function (a, b) { return a[0] - b[0]; }).forEach(function (p, q) { var sx = cx + r * (-0.75 + 0.5 * q); jg.appendChild(svg('line', { x1: sx, y1: base, x2: p[0], y2: p[1] - 5 })); });
    hits.jellies.push({ x: cx, y: base - r * 0.6, r: r, t: J.t, n: 4 });
  });
  /* the lashings: where three or more sticks meet */
  Object.keys(degs).forEach(function (id) { if (degs[id] < 3) return; var n = WEB.nodes[id] || byId[id]; if (!n) return; var p = P(n); g.appendChild(svg('rect', { x: p[0] - 4, y: p[1] - 4, width: 8, height: 8, 'class': 'lash', transform: 'rotate(45 ' + p[0] + ' ' + p[1] + ')' })); });
  /* the cells: a dot in the earth tone of its kind; opened, ringed; one's own, larger; the one open now, its name and a thread */
  list.forEach(function (n) {
    var p = P(n), me = net.focus && n.id === net.focus.id, seen = pathOn() && !!WEB.nodes[n.id], r = me ? 6 : n.mine ? 4.6 : seen ? 4 : n.live ? 2.8 : 3.4;
    var kk = svg('g', { 'class': me && net.fresh === n.id ? 'fall' : '' });
    if (me && n.mine) kk.appendChild(svg('line', { x1: p[0], y1: p[1] + r, x2: p[0], y2: p[1] + r + 24, 'class': 'd' }));
    if (n.icon) { var ic = svg('image', { x: p[0] - 12, y: p[1] - 12, width: 24, height: 24 }); ic.setAttributeNS('http://www.w3.org/1999/xlink', 'href', n.icon); ic.setAttribute('href', n.icon); kk.appendChild(ic); }
    else { var c = svg('circle', { cx: p[0], cy: p[1], r: r, 'class': 'cell' + (seen ? ' seen' : '') + (me ? ' me' : '') + (n.mine ? ' mine' : '') }); c.style.fill = toneOf(n); kk.appendChild(c); }
    if (me) { var t = svg('text', { x: p[0] + 10, y: p[1] - 8 }); t.textContent = nameOf(n).toUpperCase().slice(0, 22); g.appendChild(t); }
    g.appendChild(kk); hits.knots.push({ x: p[0], y: p[1], n: n });
  });
  if (net.fresh) setTimeout(function () { net.fresh = null; }, 2600);
}
/* W.I.S.H. on the map beside it: only the posters of the threads shown (the search narrows them), each its photograph in a frame;
   the one open is larger, ringed, and tied to the sightings revealed beside it, so its constellation stands out from the rest */
function drawWish() {
  var g = svg('g', { 'class': 'wishmap' }); netEl.appendChild(g); var F = net.focus;
  if (F && isFinite(F.lat)) (F.seen || []).forEach(function (o) { if (!isFinite(o.lat)) return; var p = px(F.lat, F.lng), q = px(o.lat, o.lng); g.appendChild(svg('path', { d: arc(p, q, 0.18), 'class': 'w near' })); g.appendChild(svg('circle', { cx: q[0], cy: q[1], r: 3.4, 'class': 'cell', style: 'fill:' + toneOf(o) })); hits.sticks.push({ a: p, b: q, why: 'near ' + nameOf(F) + ': ' + nameOf(o) + (o.d ? ' · ' + far(o.d) : '') }); });
  (net.wishList || []).forEach(function (t) {
    var n = t.n; if (!isFinite(n.lat)) return; var p = px(n.lat, n.lng), me = F && F.id === n.id, z = me ? 44 : 26, pic = PHOTOS[n.id] || n.thumb || n.photoURL || '';
    var k = svg('g', { 'class': 'poster' + (me ? ' me' : '') + (n.issue ? ' u' : '') });
    k.appendChild(svg('line', { x1: p[0], y1: p[1], x2: p[0], y2: p[1] - 10, 'class': 'd' }));
    k.appendChild(svg('rect', { x: p[0] - z / 2 - 2, y: p[1] - 12 - z - 2, width: z + 4, height: z + 4, 'class': 'frame' }));
    if (pic) { var im = svg('image', { x: p[0] - z / 2, y: p[1] - 12 - z, width: z, height: z, preserveAspectRatio: 'xMidYMid slice' }); im.setAttribute('href', pic); im.setAttributeNS('http://www.w3.org/1999/xlink', 'href', pic); k.appendChild(im); }
    k.appendChild(svg('circle', { cx: p[0], cy: p[1], r: me ? 4.5 : 3, 'class': 'cell', style: 'fill:' + toneOf(n) }));
    if (t.reps.length) { var tx = svg('text', { x: p[0] + z / 2 + 4, y: p[1] - 12 - z + 8 }); tx.textContent = t.reps.length + ' ✎'; k.appendChild(tx); }
    g.appendChild(k); hits.knots.push({ x: p[0], y: p[1] - 12 - z / 2, n: n, wish: t });
  });
}
var segD = function (p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
function hitAt(x, y) {
  var best = null, bd = 16; hits.knots.forEach(function (k) { var d = Math.hypot(k.x - x, k.y - y); if (d < bd) { bd = d; best = k; } }); if (best) return best;
  return null;
}
/* what the pointer is over, said small: whose knot and when; which two a stick ties and how far apart; what a jellyfish gathers */
var tipEl = $('#tip');
function hover(x, y) {
  var t = '', k = hitAt(x, y);
  if (k) { var n = k.n; t = (n.mine ? '● ' : n.live ? '· ' : '○ ') + nameOf(n) + (n.at ? ' · ' + ago(n.at) : '') + (n.d ? ' · ' + far(n.d) : ''); }
  else { var j = hits.jellies.filter(function (q) { return Math.hypot(q.x - x, q.y - y) < q.r * 0.8; })[0]; if (j) t = '◠ irukandji · four ' + j.t + ', opened';
    else { var s = hits.sticks.filter(function (q) { return segD([x, y], q.a, q.b) < 5; })[0]; if (s) t = s.why || (nameOf(s.na) + ' — ' + nameOf(s.nb)); } }
  if (!t) { tipEl.hidden = true; return; }
  tipEl.textContent = t; tipEl.hidden = false; tipEl.style.left = Math.min(x + 12, innerWidth - tipEl.offsetWidth - 6) + 'px'; tipEl.style.top = Math.max(6, y - 26) + 'px';
}
terrain.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' && !e.buttons) hover(e.clientX, e.clientY); });
terrain.addEventListener('pointerleave', function () { tipEl.hidden = true; });
/* the map, moved far enough, brings in what is about there */
var liveT = 0;
function moreLive() { clearTimeout(liveT); liveT = setTimeout(function () { if (!net.live) return; loadLive(map.lat, map.lng).then(function () { render(); }); }, 600); }
/* ───────── the chart, after the Marshall Islands stick charts: a frame of sticks that run on past their joins and are lashed where
   they cross; a straight stick for each connection, overshooting its knots; shells and beads strung in clusters where sticks meet;
   one long swell bent across; every stick with its shadow on the wall. One drawing for the map, the receipt and the saved art ───────── */
function chart(pts, pairs, seed, beadOk) {
  var s = (seed || 7) % 2147483646 + 1; var rnd = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  var C = { sticks: [], beads: [], lash: [] }; if (!pts.length) return C;
  var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
  var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
  if (x1 - x0 < 120) { var cx = (x0 + x1) / 2; x0 = cx - 60; x1 = cx + 60; } if (y1 - y0 < 90) { var cy = (y0 + y1) / 2; y0 = cy - 45; y1 = cy + 45; }
  var pad = Math.max(26, (x1 - x0) * 0.16), L = x0 - pad, R = x1 + pad, T = y0 - pad, Bt = y1 + pad, oh = function () { return 14 + rnd() * 26; };
  var H = [T, Bt]; var n = Bt - T > 180 ? 2 : 1; for (var i = 1; i <= n; i++) H.splice(i, 0, T + (Bt - T) * i / (n + 1) + (rnd() - 0.5) * 18);
  [L, R].forEach(function (x) { var dx = (rnd() - 0.5) * 8; C.sticks.push({ a: [x, T - oh()], b: [x + dx, Bt + oh()], bow: (rnd() - 0.5) * 6, w: 'frame' }); });
  H.forEach(function (y) { var dy = (rnd() - 0.5) * 6; C.sticks.push({ a: [L - oh(), y], b: [R + oh(), y + dy], bow: 2 + rnd() * 4, w: 'frame' }); C.lash.push([L, y], [R + (dy ? 0 : 0), y + dy]); });
  if (pts.length >= 3) C.sticks.push({ a: [L - oh(), T + (Bt - T) * 0.3], b: [R, Bt], bow: -(Bt - T) * 0.32, w: 'swell' });
  var ends = {}; var mark = function (k, d) { (ends[k] = ends[k] || []).push(d); };
  pairs.forEach(function (pr) {
    var a = pts[pr[0]], b = pts[pr[1]]; var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy); if (d < 3) return; var ux = dx / d, uy = dy / d, e = 10 + rnd() * 10;
    C.sticks.push({ a: [a[0] - ux * e, a[1] - uy * e], b: [b[0] + ux * e, b[1] + uy * e], bow: 0, w: 'link', fresh: pr[2] });
    mark(pr[0], [ux, uy]); mark(pr[1], [-ux, -uy]);
  });
  pts.forEach(function (p, k) {
    if (beadOk && !beadOk(k)) return;
    var dirs = ends[k] || [[1, 0]]; dirs.slice(0, 2).forEach(function (u) { var m = 2 + Math.floor(rnd() * 3); for (var j = 1; j <= m; j++) C.beads.push({ x: p[0] + u[0] * (5 + j * 6), y: p[1] + u[1] * (5 + j * 6), ang: Math.atan2(u[1], u[0]) * 180 / Math.PI }); });
  });
  return C;
}
function stickPath(st) { var a = st.a, b = st.b, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; return 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'Q' + (mx - dy / d * st.bow * 2).toFixed(1) + ' ' + (my + dx / d * st.bow * 2).toFixed(1) + ' ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1); }
function chartSVG(g, C) {
  var sh = svg('g', { 'class': 'shadow', transform: 'translate(0 9)' }); g.appendChild(sh);
  C.sticks.forEach(function (st) { sh.appendChild(svg('path', { d: stickPath(st) })); });
  C.sticks.forEach(function (st, i) {
    var p = svg('path', { d: stickPath(st), 'class': 'stick ' + st.w }); g.appendChild(p);
    if (st.fresh) { p.setAttribute('class', 'stick link draw'); p.style.setProperty('--len', Math.round(Math.hypot(st.b[0] - st.a[0], st.b[1] - st.a[1]) * 1.1)); p.style.animationDelay = (0.5 + i * 0.12) + 's'; }
  });
  C.lash.forEach(function (l) { g.appendChild(svg('rect', { x: l[0] - 2.5, y: l[1] - 2.5, width: 5, height: 5, 'class': 'lash', transform: 'rotate(45 ' + l[0] + ' ' + l[1] + ')' })); });
  C.beads.forEach(function (b) { g.appendChild(svg('ellipse', { cx: b.x, cy: b.y, rx: 3.1, ry: 2.2, 'class': 'bead', transform: 'rotate(' + b.ang.toFixed(0) + ' ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1) + ')' })); });
}
/* the same on a canvas: ink is the sticks' colour, shade their shadow (none on a thermal receipt) */
function chartCanvas(x, C, ink, bead, shade, k) {
  k = k || 1; x.lineCap = 'round';
  var stroke = function (st) { var a = st.a, b = st.b, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo(mx - dy / d * st.bow * 2, my + dx / d * st.bow * 2, b[0], b[1]); x.stroke(); };
  if (shade) { x.save(); x.translate(0, 12 * k); x.strokeStyle = shade; x.lineWidth = 3 * k; C.sticks.forEach(stroke); x.restore(); }
  x.strokeStyle = ink; C.sticks.forEach(function (st) { x.lineWidth = (st.w === 'link' ? 2.2 : 3) * k; stroke(st); });
  x.fillStyle = bead; C.lash.forEach(function (l) { x.save(); x.translate(l[0], l[1]); x.rotate(Math.PI / 4); x.fillRect(-3 * k, -3 * k, 6 * k, 6 * k); x.restore(); });
  C.beads.forEach(function (b) { x.save(); x.translate(b.x, b.y); x.rotate(b.ang * Math.PI / 180); x.beginPath(); x.ellipse(0, 0, 3.4 * k, 2.4 * k, 0, 0, 7); x.fill(); x.restore(); });
}
var seedOf = function (list) { var h = 0; list.forEach(function (n) { var t = String(n.id); for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; }); return Math.abs(h) || 7; };
function kin(a, b) { return !!((a.sp && a.sp === b.sp) || (a.cn && a.cn === b.cn && dist(a, b) < 2500) || (a.issue && a.issue === b.issue && dist(a, b) < 3000)); }
function dist(a, b) { var R = 6371000, r = Math.PI / 180; var x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.sqrt(x * x + y * y) * R; }

/* ───────── the field pack: loaded once, when first needed, or never if switched off ───────── */
var DB = null, dbP = null;
function db() {
  if (!PACKS.field) return Promise.resolve(null);
  if (!dbP) dbP = fetch('base-db.json').then(function (r) { return r.json(); }).then(function (j) { DB = j; return j; }).catch(function () { dbP = null; return null; });
  return dbP;
}

/* ───────── the engine: what was said and tagged → the life, the need, the season, the few facts, the few connections.
   Narrow on purpose: El Niño touches everything, so it is said only when this life is in this month's window ───────── */
var ISSUES = [
  { k: 'young', t: 'YOUNG', re: /fledg|baby|babies|chick|nestling|juvenile|joey|\bpup|\byoung\b|on the ground|fell out|fallen from|nest\b/i, call: 'WILDLIFE', th: ['births'],
    say: 'Feathered and hopping? A fledgling: leave it, its parents feed it for weeks. Keep dogs, cats and people back. Bald, hurt or on a road: call.' },
  { k: 'hurt', t: 'INJURED', re: /injur|hurt|bleed|broken|wing down|limp|hit by|stunned|trapped|tangled|caught in|netting|fishing line|attacked/i, call: 'WILDLIFE', th: ['cats'],
    say: 'Cover it with a towel, lift it into a box, keep it dark and quiet, no food or water. Then call.' },
  { k: 'dead', t: 'DEAD', re: /\bdead\b|died|dying|carcass|roadkill|body of/i, call: 'DEAD',
    say: 'Do not touch a dead wild bird: report it (bird flu watch). A dead possum or kangaroo may carry a live young in its pouch: call.' },
  { k: 'heat', t: 'HEAT', re: /heat|\bhot\b|panting|collaps|dehydrat|\b4\d ?°|scorch/i, call: 'WILDLIFE', th: ['heat', 'nights'],
    say: 'Shallow water at several heights, in shade, with a stick to climb out. Never touch a flying-fox: call.' },
  { k: 'water', t: 'WATER', re: /dry pond|dried|drought|no water|polluted|oil on|scum|algae|creek.*(low|dry)|dead fish/i, call: 'WATER', th: ['drought'],
    say: 'Report polluted or dried-up waterways to Melbourne Water. Leave shallow water out in dry spells.' },
  { k: 'swoop', t: 'SWOOPING', re: /swoop|dive.?bomb|attacking (me|people|cyclists)/i, call: '',
    say: 'Only nesting birds swoop, for about six weeks. Detour, walk the bike, wear a hat; never throw anything.' },
  { k: 'snake', t: 'SNAKE', re: /snake/i, call: 'SNAKE',
    say: 'Stand still, then back away. Never try to catch or kill it. Keep dogs on a lead. A licensed catcher can move it.' },
  { k: 'litter', t: 'LITTER', re: /litter|rubbish|plastic|trash|balloon|bottle|wrapper|six.?pack/i, call: '', th: ['litter'],
    say: 'Lift it if it is safe. Cut any loop of string, line or plastic before it goes in the bin.' },
  { k: 'tree', t: 'TREES', re: /felled|chainsaw|cut(ting)? down|lopp|prun|removed|trees? (is |are |was )?(down|fell|coming down|being cut)|(branch|limb)(es|s)? (down|fell|fallen)/i, call: 'COUNCIL', th: ['heat'],
    say: 'Old trees with hollows are homes. Check for life before work starts, and ask the council what is planned.' },
  { k: 'light', t: 'LIGHT', re: /\blights?\b|floodl|glare|street ?lamp/i, call: '', th: ['light'],
    say: 'Lights off, or shielded and pointed down, after 10 pm: moths, bats and birds steer by the dark.' },
  { k: 'cats', t: 'CATS', re: /\bcats?\b|kitten|\bdogs?\b|off.?lead|preyed|predat/i, call: '', th: ['cats'],
    say: 'Keep cats in from dusk to dawn, dogs on a lead near nests and burrows.' },
  { k: 'poison', t: 'POISON', re: /spray|poison|bait|pesticide|herbicide|glyphosate|rat ?sack/i, call: '', th: ['poison'],
    say: 'Rat baits kill the owls that eat the rats: snap traps instead. Ask for footpaths to go spray-free.' },
];
var CALLS = { WILDLIFE: 'WILDLIFE VICTORIA', DEAD: 'SICK OR DEAD WILD BIRDS', SNAKE: 'DEECA', EMERGENCY: 'EMERGENCY' };
function contact(label) { var c = (B.contacts || []).filter(function (x) { return x[1].indexOf(label) === 0; })[0]; return c ? { n: c[0], label: c[1], tel: c[2] } : null; }
function callOf(code) {
  if (code === 'WATER') return { n: '131 722', label: 'MELBOURNE WATER', tel: 'tel:131722' };
  if (code === 'COUNCIL') return null;
  return CALLS[code] ? contact(CALLS[code]) : null;
}
var GROUPS = { parrot: /parrot|cockatoo|lorikeet|rosella|galah|corella/, waterbird: /\bduck|swan|heron|ibis|cormorant|waterbird|coot|moorhen|grebe|egret/, owl: /\bowl|frogmouth/,
  raptor: /hawk|eagle|falcon|kite\b|raptor|goshawk/, flyingfox: /flying.?fox|fruit bat|bat camp/, bat: /\bbat\b|microbat/, possum: /possum/, macropod: /kangaroo|wallaby/,
  frog: /frog|tadpole/, snake: /snake/, lizard: /lizard|skink|blue.?tongue|gecko|dragon/, turtle: /turtle|tortoise/, bee: /\bbees?\b|swarm|hive/, butterfly: /butterfl|caterpillar/,
  moth: /\bmoth/, spider: /spider/, dragonfly: /dragonfl|damselfl/, bird: /\bbirds?\b|chick|fledg|nestling|magpie|raven|crow|wren|honeyeater|wattlebird|myna|pigeon|dove|sparrow|blackbird|swallow/ };
/* the lives most often met here: the first guess when a name fits several */
var COMMON = ['rainbow-lorikeet', 'aus-magpie', 'noisy-miner', 'little-raven', 'common-myna', 'brushtail', 'ringtail', 'ghff', 'sc-cockatoo', 'black-duck', 'white-ibis', 'little-wattlebird',
  'red-wattlebird', 'tawny-frogmouth', 'welcome-swallow', 'blue-tongue', 'garden-skink', 'tiger-snake', 'eastern-froglet', 'european-honey-bee', 'cabbage-white', 'huntsman'];
var GENERIC = /^(common|australian|eastern|little|great|lesser|southern|northern|red|white|black|grey|gray|blue|brown|spotted|striped|the|and|of|new|holland|garden)$/;
var lower = function (s) { return String(s || '').toLowerCase().replace(/[-–]/g, ' '); };
function months(str, ch) {
  /* the months a field string marks with ch, as one run: JUN–JAN */
  if (!str) return ''; var on = []; for (var i = 0; i < 12; i++) on.push(str[i] === ch);
  if (on.every(Boolean)) return 'ALL YEAR'; if (!on.some(Boolean)) return '';
  var s = 0; for (var i2 = 0; i2 < 12; i2++) if (on[i2] && !on[(i2 + 11) % 12]) { s = i2; break; }
  var e = s; while (on[(e + 1) % 12] && (e + 1) % 12 !== s) e = (e + 1) % 12; return s === e ? MON[s] : MON[s] + '–' + MON[e];
}
function outlookNow() {
  var O = DB && DB.outlook; if (!O || !O.start) return null; var d = new Date(); var i = (d.getFullYear() - O.start[0]) * 12 + d.getMonth() - O.start[1];
  if (i < 0 || i > 11) return null; var w = (O.windows || []).filter(function (x) { return x.a <= x.b ? M >= x.a && M <= x.b : M >= x.a || M <= x.b; })[0];
  return { say: O.say ? O.say[O.h[i]] : '', nino: O.nino ? O.nino[i] : '', win: w || null };
}
function guess(text) {
  var t = ' ' + lower(text) + ' '; var out = [];
  var group = null; for (var g in GROUPS) if (GROUPS[g].test(t)) { group = g; break; }
  (DB ? DB.field : []).forEach(function (f) {
    var cn = lower(f.cn).replace(/\(.*?\)/g, '').trim(), sc = 0; var words = cn.replace(/[^a-z ]/g, '').split(/\s+/).filter(Boolean); var last = words[words.length - 1] || '-';
    if (t.indexOf(' ' + cn + ' ') >= 0 || t.indexOf(' ' + cn + 's ') >= 0) sc += 20 + cn.length / 10;
    else if (new RegExp('\\b' + last + 'e?s?\\b').test(t)) sc += 8;
    words.slice(0, -1).forEach(function (w) { if (w.length > 3 && !GENERIC.test(w) && new RegExp('\\b' + w + '\\b').test(t)) sc += 3; });
    if (f.n && t.indexOf(lower(f.n)) >= 0) sc += 25;
    if (!sc) return;
    if (group && f.g === group) sc += 1;
    if (f.act && f.act[M] === 'A') sc += 0.4; if (f.st === 'N') sc += 0.2; if (COMMON.indexOf(f.id) >= 0) sc += 0.6;
    out.push({ f: f, sc: sc });
  });
  out.sort(function (a, b) { return b.sc - a.sc; });
  var top = out.filter(function (o) { return o.sc >= 8; }).slice(0, 3).map(function (o) { return o.f; });
  return { sp: top[0] || null, alts: top.slice(1), group: top[0] ? top[0].g : group };
}
function issueOf(text, tags) {
  var t = text + ' ' + (tags || []).join(' ');
  for (var i = 0; i < ISSUES.length; i++) if (tags && tags.indexOf(ISSUES[i].t) >= 0) return ISSUES[i];
  for (var j = 0; j < ISSUES.length; j++) if (ISSUES[j].re.test(t)) return ISSUES[j];
  return null;
}
function related(sp, group, issue) {
  if (!DB) return [];
  var re = issue && issue.k === 'young' ? /fledg|young|chick|ground|pups?\b|juvenile/i : issue ? issue.re : null;
  var out = [];
  DB.field.forEach(function (f) {
    if (sp && f.id === sp.id) return; var sc = 0; var txt = [f.note, f.event, f.aware, f.help].join(' ');
    if (group && f.g === group) sc += 3; else if (group && (group === 'parrot' || group === 'bird' || group === 'owl') && (f.g === 'bird' || f.g === 'parrot' || f.g === 'owl')) sc += 1.5;
    if (re && re.test(txt)) sc += 2;
    if (issue && issue.k === 'young' && f.brd && f.brd[M] === 'B') sc += 1.5;
    if (issue && issue.k === 'heat' && f.heat >= 3) sc += 1.5;
    if (f.act && f.act[M] === 'A') sc += 0.5;
    if (sc >= 4) out.push({ f: f, sc: sc });
  });
  out.sort(function (a, b) { return b.sc - a.sc; });
  return out.slice(0, 3).map(function (o) { return o.f; });
}
function caseOf(group, issue) {
  if (!DB || !DB.briefs) return null; var best = null, bs = 0;
  DB.briefs.forEach(function (b) {
    var sc = 0; if (group && b.g && b.g.indexOf(group) >= 0) sc += 2; else if (b.g && b.g.indexOf('any') >= 0) sc += 0.5;
    if (issue && issue.th && b.dz && issue.th.some(function (d) { return b.dz.indexOf(d) >= 0; })) sc += 3;
    if (b.m && b.m.indexOf(M) >= 0) sc += 1;
    if (sc > bs) { bs = sc; best = b; }
  });
  return bs >= 4 ? best : null;
}
/* the reading: three lines at most, who to call, and up to three connections (lives, or one case that worked elsewhere) */
function read(n) {
  var text = (n.say || '') + ' ' + (n.tags || []).join(' ');
  var g = n.spId && DB ? { sp: DB.field.filter(function (f) { return f.id === n.spId; })[0] || null, alts: [], group: null } : guess(text);
  if (g.sp && !g.group) g.group = g.sp.g;
  var issue = issueOf(text, n.tags); var sp = g.sp;
  var lines = [];
  if (issue) lines.push({ t: issue.say, alert: true });
  if (sp) {
    var spec = issue && issue.k === 'young' ? (/fledg|ground|young/i.test(sp.note || '') ? sp.note : sp.harm || sp.help) : issue && issue.k === 'heat' ? (sp.help || sp.aware) : issue ? (sp.help || sp.harm) : (sp.aware || sp.help);
    if (spec) lines.push({ t: spec, s: sp.cn.toUpperCase() });
  }
  var season = '';
  if (sp && sp.brd && sp.brd[M] === 'B') season = 'BREEDING ' + months(sp.brd, 'B') + ': young are about now.';
  else if (sp && sp.event) season = sp.event + '.';
  var o = outlookNow(); var grp = g.group;
  if (o && o.win && grp && o.win.g.indexOf(grp) >= 0) season += (season ? ' ' : '') + 'El Niño, ' + o.win.w.toLowerCase() + ': ' + o.win.why;
  if (season) lines.push({ t: season, s: 'NOW' });
  /* today's heat, for a life that suffers in it: said only when the day is hot */
  var hot = !!(n.wx && n.wx.max >= 35 && sp && sp.heat >= 2);
  if (hot) lines.splice(issue ? 1 : 0, 0, { t: Math.round(n.wx.max) + '° today. ' + (sp.help || 'Water out, in shade.'), alert: true });
  if (!lines.length && !DB && PACKS.field) lines.push({ t: '· · ·', s: '' });
  var call = issue ? callOf(issue.call) : sp && sp.call === 'wildlife' ? contact('WILDLIFE VICTORIA') : sp && sp.call === 'snake' ? contact('DEECA') : null;
  var rel = related(sp, grp, issue).map(function (f) { return { id: f.id, label: f.cn, sub: f.brd && f.brd[M] === 'B' ? 'BREEDING NOW' : f.g.toUpperCase(), f: f }; });
  var cs = caseOf(grp, issue); if (cs) { if (rel.length >= 3) rel.pop(); rel.push({ id: cs.id, label: cs.t, sub: (cs.city || cs.after || '') + (cs.yr ? ' ' + cs.yr : ''), brief: cs }); }
  var near = NOTES.concat(SHARED).filter(function (x) { return x.id !== n.id && ((sp && x.sp === sp.id) || (issue && x.issue === issue.k && dist(x, n) < 3000)); }).slice(0, 3);
  return { sp: sp, alts: g.alts, group: grp, issue: issue, hot: hot, lines: lines.slice(0, 3), call: call, rel: rel, near: near };
}

/* ───────── the sheet: everything opens here. Its head is a glyph and a close; no titles ───────── */
var sheet = $('#sheet');
function open(html, half, cls) {
  sheet.innerHTML = html; sheet.hidden = false; document.body.classList.remove('sheetmin'); sheet.dataset.k = ''; sheet.className = (half ? 'half ' : '') + (cls || ''); sheet.scrollTop = 0;
  net.wish = false; document.body.classList.remove('wishmap'); if (ORB) ORB.quiet(); document.body.classList.add('away'); document.body.classList.toggle('half', !!half); document.body.classList.toggle('wide', /\bwide\b/.test(cls || '')); sheet.style.height = ''; sheet.style.maxHeight = ''; rail(); render(); backKey(); if (window.AURA) AURA.sleep();
  var x = $('.x', sheet); if (x) x.addEventListener('click', back);
}
/* back: a view opened from a page returns to that page when closed (a poster from PRINT goes back to PRINT, a print from a thread
   back to the thread); a page itself closes to the start */
var BACKTO = null, PAGE = null, PAGEHASH = '';
var SHEET_H = 0;
function rail() {
  if (innerWidth >= 760 || !sheet.classList.contains('half')) return; var g = document.createElement('div'); g.className = 'grip'; g.setAttribute('aria-label', 'Slide'); sheet.insertBefore(g, sheet.firstChild);
  if (SHEET_H) { sheet.style.height = SHEET_H + 'px'; sheet.style.maxHeight = 'none'; }
  var y0 = 0, h0 = 0, on = false;
  g.addEventListener('pointerdown', function (e) { on = true; y0 = e.clientY; h0 = sheet.getBoundingClientRect().height; try { g.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } sheet.classList.add('sliding'); });
  g.addEventListener('pointermove', function (e) { if (!on) return; var h = Math.max(56, Math.min(innerHeight - 60, h0 + (y0 - e.clientY))); sheet.style.height = h + 'px'; sheet.style.maxHeight = 'none'; });
  var up = function () { if (!on) return; on = false; sheet.classList.remove('sliding'); var h = sheet.getBoundingClientRect().height, stops = [56, innerHeight * 0.3, innerHeight * 0.55, innerHeight - 60], best = stops[0];
    stops.forEach(function (s0) { if (Math.abs(s0 - h) < Math.abs(best - h)) best = s0; }); SHEET_H = Math.round(best); sheet.style.height = SHEET_H + 'px'; render(); };
  g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
}
function backKey() { var x = $('#sheet .hd .x'); if (!x) return; if (BACKTO) { x.textContent = '←'; x.setAttribute('aria-label', 'Back'); x.title = 'Back'; x.hidden = false; } else x.hidden = true; }
function back() { var b = BACKTO; BACKTO = null; if (b) b(); else close(); }
function close() {
  dockOn(''); BACKTO = null; PAGE = null; PAGEHASH = ''; net.wish = false; net.onWish = null; sheet.hidden = true; sheet.innerHTML = ''; radioPaint = null; ['away', 'half', 'wide', 'sheetmin', 'wishmap'].forEach(function (c) { document.body.classList.remove(c); }); net.live = document.body.classList.contains('mapmode'); if (radar.on) radarOn(false);
  net.all = document.body.classList.contains('mapmode'); net.focus = null; net.links = []; net.only = null;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search); render(); if (ORB) ORB.on(); if (AC) droneSync(); if (window.AURA) AURA.wake();
}
/* the bar is the tabs: the page one is on is marked, so where one is and where else one can go are always in reach */
function dockOn(k) { $$('#top a.pg').forEach(function (a) { var on = a.getAttribute('href') === '#' + k; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
var glyph = function (id) { return '<svg class="gi" aria-hidden="true"><use href="#g-' + id + '"/></svg>'; };
var head = function (g, extra) { return '<div class="hd">' + (g ? '<span class="hg">' + glyph(g) + '</span>' : '') + (extra || '') + '<button class="x" aria-label="Close" title="Close">×</button></div>'; };
/* ───────── noticing: the photograph, where and when, a line ───────── */
function exif(buf) {
  /* the few things a JPEG says about itself: where (GPS) and when (DateTimeOriginal) */
  try {
    var v = new DataView(buf); if (v.getUint16(0) !== 0xFFD8) return {};
    var o = 2; while (o < v.byteLength - 4) {
      var mk = v.getUint16(o), len = v.getUint16(o + 2);
      if (mk === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) return tiff(v, o + 10);
      if ((mk & 0xFF00) !== 0xFF00) break; o += 2 + len;
    }
  } catch (e) { /* not readable */ }
  return {};
}
function tiff(v, t) {
  var le = v.getUint16(t) === 0x4949; var u16 = function (p) { return v.getUint16(p, le); }, u32 = function (p) { return v.getUint32(p, le); };
  var ifd = function (p) { var n = u16(p), tags = {}; for (var i = 0; i < n; i++) { var e = p + 2 + i * 12; tags[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 }; } return tags; };
  var val = function (tg) { return tg.count * ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 }[tg.type] || 1) > 4 ? t + u32(tg.at) : tg.at; };
  var rat3 = function (tg) { var p = val(tg); var r = function (i) { return u32(p + i * 8) / (u32(p + i * 8 + 4) || 1); }; return r(0) + r(1) / 60 + r(2) / 3600; };
  var str = function (tg) { var p = val(tg), s = ''; for (var i = 0; i < tg.count - 1; i++) s += String.fromCharCode(v.getUint8(p + i)); return s; };
  var out = {}; var i0 = ifd(t + u32(t + 4));
  if (i0[0x8769]) { var ex = ifd(t + u32(i0[0x8769].at)); if (ex[0x9003]) { var m = str(ex[0x9003]).match(/(\d+):(\d+):(\d+) (\d+):(\d+)/); if (m) out.t = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime(); } }
  if (i0[0x8825]) { var gp = ifd(t + u32(i0[0x8825].at)); if (gp[2] && gp[4]) { out.lat = rat3(gp[2]) * (gp[1] && str(gp[1]) === 'S' ? -1 : 1); out.lng = rat3(gp[4]) * (gp[3] && str(gp[3]) === 'W' ? -1 : 1); if (!isFinite(out.lat) || (!out.lat && !out.lng)) { delete out.lat; delete out.lng; } } }
  return out;
}
function loadImg(src) { return new Promise(function (res, rej) { var im = new Image(), t = setTimeout(function () { rej(new Error('slow')); }, 12000); im.onload = function () { clearTimeout(t); res(im); }; im.onerror = function () { clearTimeout(t); rej(new Error('image')); }; im.src = src; }); }
function shrink(im, N, q) { var w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height, k = Math.min(1, N / Math.max(w0, h0)); var c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); }
var cur = null;    /* the noticing being made */
var PHOTOS = {};   /* full photographs, this visit only: what is kept is the small one */
/* a photograph in: its own GPS and time read first; the picture by any means the browser has (an image, a bitmap); if none can
   read it, the noticing still goes on, without its picture, rather than nothing happening */
function onShot(file) {
  if (!file) return; document.body.classList.add('busy');
  var url = URL.createObjectURL(file);
  var exP = new Promise(function (res) { try { var fr = new FileReader(); fr.onload = function () { res(exif(fr.result)); }; fr.onerror = function () { res({}); }; fr.readAsArrayBuffer(file.slice(0, 256 * 1024)); } catch (e) { res({}); } });
  /* what the small reader cannot read (HEIC, a photograph passed through an app), exifr reads; never longer than three seconds */
  exP = exP.then(function (ex) { if (ex && ex.lat != null && ex.t) return ex; return Promise.race([lib('exifr', function () { return window.exifr; }).then(function (ok) {
    if (!ok) return ex || {}; return window.exifr.parse(file, { gps: true, pick: ['DateTimeOriginal', 'CreateDate', 'latitude', 'longitude'] }).then(function (o) { o = o || {}; var t = o.DateTimeOriginal || o.CreateDate; return { lat: isFinite(o.latitude) ? o.latitude : (ex || {}).lat, lng: isFinite(o.longitude) ? o.longitude : (ex || {}).lng, t: t ? +new Date(t) : (ex || {}).t }; }).catch(function () { return ex || {}; });
  }), new Promise(function (res) { setTimeout(function () { res(ex || {}); }, 3000); })]); });
  var imP = loadImg(url).catch(function () {
    return window.createImageBitmap ? createImageBitmap(file).then(function (bm) { var c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); return c; }) : Promise.reject();
  }).catch(function () { return null; });
  Promise.all([exP, imP]).then(function (got) {
    var ex = got[0] || {}, im = got[1], photo = '', thumb = '';
    if (im) { try { photo = shrink(im, 900, 0.78); if (photo.length > 400e3) photo = shrink(im, 640, 0.7); thumb = shrink(im, 220, 0.7); } catch (e) { photo = thumb = ''; } }
    cur = { id: 'n' + Date.now().toString(36), at: ex.t || Date.now(), photo: photo, thumb: thumb, say: '', tags: [], mine: true };
    if (ex.lat != null) { cur.lat = ex.lat; cur.lng = ex.lng; cur.src = 'PHOTO'; } else { cur.lat = map.lat; cur.lng = map.lng; cur.src = 'MAP'; locate(); }
    document.body.classList.remove('busy'); setTimeout(function () { URL.revokeObjectURL(url); }, 4000); db(); stepW();
  });
}
/* where: the photograph's own GPS first; else the phone is asked; else a touch on the map */
function locate(force) {
  var b = $('#n-loc'); if (!navigator.geolocation) { if (b) b.classList.add('no'); return; }
  if (b) b.classList.add('wait');
  navigator.geolocation.getCurrentPosition(function (p) {
    if (!cur || (cur.src === 'TAP' && !force)) return; cur.lat = p.coords.latitude; cur.lng = p.coords.longitude; cur.src = 'HERE'; focusOn(cur.lat, cur.lng, 17); whereLine(); reading();
  }, function () { var bb = $('#n-loc'); if (bb) { bb.classList.remove('wait'); bb.classList.add('no'); } whereLine(); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}
function whereLine() {
  var el = $('#n-where'); if (!el || !cur) return; el.textContent = when(cur.at) + ' · ' + ll(cur.lat, cur.lng); el.className = cur.src === 'MAP' ? 'blink' : '';
  var b = $('#n-loc'); if (b) { b.classList.remove('wait'); b.classList.toggle('on', cur.src === 'HERE' || cur.src === 'PHOTO'); }
}
function onTap(x, y) {
  var c = document.body.classList;
  if (cur && !sheet.hidden && $('#n-where')) { var p = at(x, y); cur.lat = p.lat; cur.lng = p.lng; cur.src = 'TAP'; whereLine(); net.focus = cur; net.links = []; render(); reading(); return; }
  var h0 = net.wish ? hitAt(x, y) : null; if (h0 && h0.wish && net.onWish) { net.onWish(h0.wish); return; }
  if (!c.contains('mapmode') && !c.contains('half')) return;
  var h = hitAt(x, y);
  if (h && h.n) { if (SEQ.rec && placeNote(h.n)) { lit(h.n); return; } peek(h.n); return; }
  /* a stick or a jellyfish touched: what it ties, said for a moment */
  hover(x, y); if (!tipEl.hidden) { clearTimeout(tipEl.__t); tipEl.__t = setTimeout(function () { tipEl.hidden = true; }, 2600); return; }
  if (!peekEl.hidden) { peek(null); return; }
  if (c.contains('mapmode') && sheet.hidden) { var g = at(x, y); placeAt(g.lat, g.lng); }
}
/* ───────── where it is, and in what weather: the suburb, the nearest named place or water, the suburb's canopy, today's heat,
   El Niño now. These come with the noticing as data; each can be left off ───────── */
var SUBURBS = [['Brunswick', -37.767, 144.961], ['Brunswick East', -37.771, 144.978], ['Brunswick West', -37.765, 144.944], ['Coburg', -37.744, 144.966], ['Carlton', -37.800, 144.967],
  ['Carlton North', -37.787, 144.971], ['Princes Hill', -37.783, 144.966], ['Parkville', -37.784, 144.951], ['Fitzroy', -37.799, 144.978], ['Fitzroy North', -37.783, 144.985], ['Collingwood', -37.802, 144.988],
  ['Clifton Hill', -37.789, 144.995], ['Northcote', -37.770, 145.000], ['North Melbourne', -37.799, 144.944], ['West Melbourne', -37.807, 144.940], ['Kensington', -37.794, 144.927], ['Flemington', -37.788, 144.930],
  ['Melbourne', -37.814, 144.963], ['East Melbourne', -37.813, 144.985], ['Docklands', -37.817, 144.946], ['Southbank', -37.825, 144.964]];
function nearest(list, lat, lng, max) { var best = null, bd = max; (list || []).forEach(function (p) { var d = dist({ lat: lat, lng: lng }, { lat: p[1], lng: p[2] }); if (d < bd) { bd = d; best = [p[0], d]; } }); return best; }
var WX = {};
function weather(lat, lng) {
  var k = lat.toFixed(2) + ',' + lng.toFixed(2); if (WX[k]) return WX[k];
  WX[k] = fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(3) + '&longitude=' + lng.toFixed(3) + '&daily=temperature_2m_max&timezone=Australia%2FMelbourne&forecast_days=1')
    .then(function (r) { return r.json(); }).then(function (j) { var m = j && j.daily && j.daily.temperature_2m_max; return m && m.length ? { max: m[0] } : null; }).catch(function () { return null; });
  return WX[k];
}
function context(n) {
  var out = [], sub = nearest(SUBURBS, n.lat, n.lng, 4000);
  if (sub) out.push(sub[0].toUpperCase());
  if (DB) { var w = nearest(DB.waters, n.lat, n.lng, 450), pl = nearest(DB.places, n.lat, n.lng, 200), at2 = w || pl; if (at2) out.push(at2[0].toUpperCase().slice(0, 30)); if (sub && DB.canopy && DB.canopy[sub[0].toUpperCase()]) out.push('CANOPY ' + DB.canopy[sub[0].toUpperCase()] + '%'); }
  if (n.wx && n.wx.max != null) out.push(Math.round(n.wx.max) + '° TODAY');
  var o = outlookNow(); if (o && o.nino) out.push('NIÑO 3.4 ' + o.nino.replace(/ ?(OBS|PEAK)/, '').replace('≈', ''));
  return out;
}

/* ───────── a noticing: the photograph with where and when, a line, what it is. The engine stays underneath: what it reads is
   offered once, as the life it may be; an alert shows only when there is a real one; the place, the canopy, the heat and El Niño
   travel with the record unseen ───────── */
function stepW() {
  dockOn('print');
  focusOn(cur.lat, cur.lng, 17); net.focus = cur; net.links = []; render();
  open('<div class="hd"><span id="n-where"></span><button class="g loc" id="n-loc" aria-label="Where I am" title="Where I am">◎</button><button class="x" aria-label="Close" title="Close">×</button></div>' +
    (cur.photo ? '<div class="ph"><img alt="" src="' + cur.photo + '"></div>' : '') +
    '<div class="say-row"><span class="pr">&gt;</span><textarea id="n-say" class="say" rows="1" maxlength="200" aria-label="What is happening"></textarea></div>' +
    '<div class="who" id="n-who"></div><div id="n-alert"></div>' +
    '<button class="go next" id="n-next" aria-label="Next" title="Next">→</button>', true);
  whereLine(); var say = $('#n-say'), tmr = 0; say.value = cur.say || ''; if (!('ontouchstart' in window)) say.focus();
  say.addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(function () { cur.say = say.value.trim(); cur.spId = null; cur.spNone = false; reading(); }, 220); });
  $('#n-loc').addEventListener('click', function () { locate(true); });
  $('#n-next').addEventListener('click', function () { cur.say = say.value.trim(); place(); revealStep(cur.note); });
  db().then(reading); reading();
}
/* only what is real and timely: a need it names, or its season now, or today's heat for a life that suffers in it */
function alertHTML(r) {
  if (!r.issue && !r.hot && !(r.sp && r.lines.some(function (l) { return l.s === 'NOW'; }))) return '';
  return '<div class="alert">' + r.lines.map(function (l) { return '<p>' + esc(l.t) + '</p>'; }).join('') +
    (r.call ? '<a class="call" href="' + esc(r.call.tel) + '"><b>' + esc(r.call.label) + '</b><span>' + esc(r.call.n) + '</span></a>' : '') + '</div>';
}
function reading() {
  if (!cur || !$('#n-who')) return;
  if (!cur.wx && !cur.wxAsked) { cur.wxAsked = 1; weather(cur.lat, cur.lng).then(function (w) { if (cur && w) { cur.wx = w; reading(); } }); }
  var r = read(cur); cur.r = r; cur.data = context(cur);
  /* the life it may be: one quiet line, changed if it is wrong */
  var opts = (r.sp ? [r.sp] : []).concat(r.alts || []);
  $('#n-who').innerHTML = opts.length || cur.spNone ? glyph('jelly') + '<select id="n-sp" aria-label="What it is">' + opts.map(function (f) { return '<option value="' + esc(f.id) + '">' + esc(f.cn) + '</option>'; }).join('') + '<option value="">—</option></select>' : '';
  var s = $('#n-sp'); if (s) { if (cur.spNone) s.value = ''; s.addEventListener('change', function () { cur.spId = s.value || null; cur.spNone = !s.value; reading(); }); }
  $('#n-alert').innerHTML = alertHTML(r);
}
function place() {
  var r = read(cur); cur.r = r;
  var n = cur.note || { id: cur.id, at: cur.at, mine: true, code: code(cur.id + '|' + cur.at) };
  n.lat = +cur.lat.toFixed(5); n.lng = +cur.lng.toFixed(5); n.src = cur.src; n.say = cur.say; n.tags = r.issue ? [r.issue.t] : [];
  n.sp = r.sp ? r.sp.id : ''; n.cn = r.sp ? r.sp.cn : ''; n.sci = r.sp ? r.sp.n : ''; n.g = r.group || ''; n.issue = r.issue ? r.issue.k : ''; n.thumb = cur.thumb;
  n.data = context(cur); n.wx = cur.wx || null; if (!cur.note && ICON_NEXT && iconOf(ICON_NEXT)) n.icon = iconOf(ICON_NEXT).src;
  if (!cur.note) { NOTES.unshift(n); net.fresh = n.id; } cur.note = n; if (cur.photo) PHOTOS[n.id] = cur.photo; saveNotes(); attend(n);
  net.focus = n; net.links = r.near; render();
}
/* ───────── placed: the knot falls onto the ground, and a few sightings of the same and of the most closely related lives near it
   are revealed and tied to it. Three at most, never everything El Niño touches. Then straight on to the receipt ───────── */
function reveal(n, r) {
  var taxa = [r.sp].concat((r.rel || []).filter(function (o) { return o.f; }).map(function (o) { return o.f; })).filter(Boolean).slice(0, 3);
  if (!taxa.length || !B.inat) return Promise.resolve([]);
  return Promise.all(taxa.map(function (f) {
    var u = B.inat + '/observations?taxon_name=' + encodeURIComponent(f.n) + '&lat=' + n.lat.toFixed(4) + '&lng=' + n.lng.toFixed(4) + '&radius=3&per_page=6&order=desc&order_by=observed_on&geoprivacy=open&locale=en';
    return fetch(u).then(function (x) { return x.json(); }).then(function (j) {
      return ((j && j.results) || []).map(function (o) {
        /* only the life asked for, never whatever else comes back */
        var c = o.geojson && o.geojson.coordinates, tx = o.taxon || {}; if (!c || !placedWell(o) || (tx.name !== f.n && lower(tx.preferred_common_name) !== lower(f.cn))) return null;
        var s = { id: 'i' + o.id, lat: +c[1], lng: +c[0], cn: (o.taxon && o.taxon.preferred_common_name) || f.cn, at: Date.parse(o.observed_on) || 0, inat: o.id };
        s.d = Math.round(dist(n, s)); return s;
      }).filter(Boolean);
    }).catch(function () { return []; });
  })).then(function (lists) {
    var out = [], seen = {}; lists.forEach(function (l) { l.sort(function (a, b) { return a.d - b.d; }); var s = l.filter(function (x) { return !seen[x.id] && x.d > 5; })[0]; if (s) { seen[s.id] = 1; out.push(s); } });
    return out.slice(0, 3);
  });
}
var far = function (d) { return d < 1000 ? d + ' m' : (d / 1000).toFixed(1) + ' km'; };
function revealStep(n) {
  var r = read({ id: n.id, say: n.say, tags: n.tags, spId: n.sp, lat: n.lat, lng: n.lng, wx: n.wx });
  open('<div class="hd"><span>' + esc((n.data || []).slice(0, 2).join(' · ') || ll(n.lat, n.lng)) + '</span><button class="x" aria-label="Close">×</button></div>' +
    '<ul class="seen" id="n-seen"><li class="wait"><span class="gl">· · ·</span></li></ul><button class="go next" id="n-print" aria-label="Next">→</button>', true, 'peek');
  var t = 0, go = function () { clearTimeout(t); if ($('#n-seen')) stepS(n); };
  $('#n-print').addEventListener('click', go);
  net.focus = n; net.links = []; net.fresh = n.id; focusOn(n.lat, n.lng, 16);
  reveal(n, r).then(function (seen) {
    if (!$('#n-seen')) return; n.seen = seen; saveNotes();
    net.focus = n; net.links = seen; net.fresh = n.id;
    if (seen.length) { var all = [n].concat(seen); fit(all); } else render();
    $('#n-seen').innerHTML = seen.length ? seen.map(function (s) { return '<li><span>' + esc(s.cn) + '</span><small>' + far(s.d) + (s.at ? ' · ' + when(s.at).slice(0, 6) : '') + '</small></li>'; }).join('') : '<li class="empty">—</li>';
    t = setTimeout(go, seen.length ? 5200 : 2000);
    sheet.addEventListener('pointerdown', function () { clearTimeout(t); }, { once: true });
  });
}
/* W.I.S.H., embodied: the engine drafts the four lines from what it knows, and offers, for each line, a few others that fit this
   poster: its life, its need, its season, a case that worked elsewhere. The letters are never printed; the lines read as a poem */
var IB = {
  young: ['The young left on the ground to be fed', 'Pets kept in while they learn to fly', 'People stepping around them, not in'],
  hurt: ['It reaches a carer within the hour', 'Netting and fishing line gone from the trees', 'Someone nearby who knows what to do'],
  dead: ['It is reported, and nothing touches it', 'We learn what happened here', 'Any young in its pouch found in time'],
  heat: ['Water out at three heights on hot days', 'Shade kept where they shelter', 'No one, bird or person, alone in the heat'],
  water: ['The water here kept clean and full', 'Runoff stopped at the drain', 'A pond for the frogs that stays wet'],
  swoop: ['The nest left be for its six weeks', 'A detour around the nest', 'Hats on and bikes walked past'],
  snake: ['It is left to move on', 'Dogs on leads along the creek', 'A licensed snake catcher called'],
  litter: ['Loops cut before they reach the bin', 'The bin here emptied before it spills', 'Less plastic sold on this strip'],
  tree: ['Old trees with hollows kept standing', 'A new tree for every one lost', 'Life checked for before the saw'],
  light: ['Lights off or pointed down after 10 pm', 'A dark corridor for bats and moths'],
  cats: ['Cats kept in from dusk to dawn', 'Dogs on leads near nests'],
  poison: ['No baits here: traps instead', 'Footpaths left unsprayed'],
};
var cap = function (s) { s = String(s || '').toLowerCase(); return s.replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }); };
function uniq(a) { var o = []; a.forEach(function (x) { x = String(x || '').trim(); if (x && o.indexOf(x) < 0) o.push(x); }); return o; }
function wishOptions(n, r) {
  var sp = r.sp, iss = r.issue, place = (n.data || [])[1] || (n.data || [])[0] || '', o = outlookNow(), cs = caseOf(r.group, iss);
  var W = [sp && (sp.cn + (place ? ' at ' + cap(place) : '') + ', ' + when(n.at).slice(0, 6)), sp && sp.aware, n.say,
    sp && sp.brd && sp.brd[M] === 'B' ? 'Nesting now, ' + months(sp.brd, 'B') : '', o && o.win && r.group && o.win.g.indexOf(r.group) >= 0 ? 'El Niño: ' + o.win.why : ''];
  /* only lines that say something true and particular: the need's own, or this life's own care; never a stock line about it */
  var I = (IB[iss && iss.k] || []).concat([sp && sp.help]);
  var S = [iss && actions(iss.say, 1), sp && sp.harm, cs && cs.i];
  var H = [r.call && r.call.label + ' ' + r.call.n, cs && ('As ' + (cs.after || 'others') + ' did' + (cs.city ? ', ' + cs.city : '') + (cs.yr ? ' ' + cs.yr : '') + (cs.fact ? ': ' + cs.fact : ''))];
  return [W, I, S, H].map(function (a) { return uniq(a).slice(0, 6); });
}
function wishLines(n, r) {
  if (n.wishText) return n.wishText.map(function (t, i) { return ['WISH'[i], t]; }).filter(function (l) { return l[1]; });
  return wishOptions(n, r).map(function (a, i) { return ['WISH'[i], a[0] || '']; }).filter(function (l) { return l[1]; });
}
/* ───────── the receipt: the photograph on its top half; under it the line, the life, the facts, what it connects to, a code ───────── */
var CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function code(seed) { var h = 2166136261; for (var i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619); h >>>= 0; var s = ''; for (var j = 0; j < 4; j++) { s += CROCK[h % 32]; h = Math.floor(h / 32); } return 'DA-' + s; }
function wrapText(x, text, w) { var words = String(text).split(/\s+/), out = [], line = ''; words.forEach(function (wd) { var t = line ? line + ' ' + wd : wd; if (x.measureText(t).width > w && line) { out.push(line); line = wd; } else line = t; }); if (line) out.push(line); return out; }
/* Atkinson dither: the photograph in black dots, as a thermal head lays them */
function dither(ctx, w, h) {
  var id = ctx.getImageData(0, 0, w, h), d = id.data, g = new Float32Array(w * h), lo = 255, hi = 0, i;
  for (i = 0; i < w * h; i++) { g[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114; if (g[i] < lo) lo = g[i]; if (g[i] > hi) hi = g[i]; }
  if (hi - lo > 24) for (i = 0; i < w * h; i++) g[i] = (g[i] - lo) / (hi - lo) * 255;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    i = y * w + x; var o = g[i] < 128 ? 0 : 255, e = (g[i] - o) / 8; g[i] = o;
    if (x + 1 < w) g[i + 1] += e; if (x + 2 < w) g[i + 2] += e;
    if (y + 1 < h) { if (x > 0) g[i + w - 1] += e; g[i + w] += e; if (x + 1 < w) g[i + w + 1] += e; }
    if (y + 2 < h) g[i + 2 * w] += e;
  }
  for (i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g[i]; d[i * 4 + 3] = 255; }
  ctx.putImageData(id, 0, 0);
}
/* wonky pixels: the picture brought down to a few dozen cells, each a little off its row, in two inks, four greys or a few colours */
function pixelArt(im, cells, tones, scale, seed) {
  var s = document.createElement('canvas'); var k = cells / Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height);
  s.width = Math.max(4, Math.round((im.naturalWidth || im.width) * k)); s.height = Math.max(4, Math.round((im.naturalHeight || im.height) * k));
  var sx = s.getContext('2d'); sx.drawImage(im, 0, 0, s.width, s.height); var d = sx.getImageData(0, 0, s.width, s.height).data;
  var out = document.createElement('canvas'); out.width = s.width * scale + 4; out.height = s.height * scale + 4; var o = out.getContext('2d');
  o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
  var r = seed || 7; var rnd = function () { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (var y = 0; y < s.height; y++) {
    var off = Math.round((rnd() - 0.5) * scale * 0.35);
    for (var x = 0; x < s.width; x++) {
      var i = (y * s.width + x) * 4, R = d[i], G = d[i + 1], Bc = d[i + 2], L = R * 0.299 + G * 0.587 + Bc * 0.114, col;
      if (tones === 2) col = L < 120 + (rnd() - 0.5) * 40 ? '#000' : null;
      else if (tones === 4) { var q = Math.round(L / 85); col = q >= 3 ? null : ['#000', '#555', '#AAA'][q]; }
      else { var p = function (v) { return Math.round(v / 127.5) * 127; }; col = 'rgb(' + p(R) + ',' + p(G) + ',' + p(Bc) + ')'; }
      if (!col) continue; var j = rnd() < 0.18 ? 1 : 0; o.fillStyle = col; o.fillRect(2 + x * scale + off, 2 + y * scale + (rnd() < 0.1 ? 1 : 0), scale + j, scale + (rnd() < 0.15 ? 1 : 0));
    }
  }
  return out;
}
var qrP = null;
function qrLib() { if (window.qrcode) return Promise.resolve(window.qrcode); if (!qrP) qrP = new Promise(function (res) { var s = document.createElement('script'); s.src = 'vendor/qrcode.js'; s.onload = function () { res(window.qrcode || null); }; s.onerror = function () { qrP = null; res(null); }; document.head.appendChild(s); }); return qrP; }
var noteURL = function (n) { var base = /\.workers\.dev$|localhost|\.test$/.test(location.hostname) ? location.origin + '/' : (B.portal || location.origin + '/'); return base.replace(/#.*$/, '') + '#n=' + n.code; };
/* opt: { art: photo | pixel | net, wish: its four lines on, show: which parts print (all, unless said) } */
function slip(n, photo, r, opt, W, boardArt) {
  if (!window.CanvasDither && !slip.waited) { slip.waited = 1; return ditherLib().then(function () { return slip(n, photo, r, opt, W, boardArt); }); }
  opt = opt || {}; var art = opt.art || 'photo', show = opt.show || { line: 1, life: 1, facts: 1, links: 1, code: 1 };
  if (art === 'sign') return signSlip(n, photo, r, W);
  var F = function (px, w) { return (w || 'bold') + ' ' + px + 'px "Courier New", Courier, monospace'; };
  /* the words a third bigger than they were (the style's size), as the poster and the booth */
  var u = W / 512 * (styleNow().size || 1.3), pad = Math.round(W * 0.04), aw = W - pad * 2;
  /* the lower half first, so the photograph can take as much again */
  var Lc = document.createElement('canvas'); Lc.width = W; Lc.height = 3000; var x = Lc.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, 3000); x.fillStyle = '#000'; x.textBaseline = 'top';
  var y = Math.round(12 * u);
  if (show.line && n.say) { x.font = F(Math.round(28 * u)); wrapText(x, n.say, aw).forEach(function (l) { x.fillText(l, pad, y); y += Math.round(32 * u); }); y += Math.round(6 * u); }
  if (show.life && n.cn) { x.font = F(Math.round(20 * u)); x.fillText(n.cn.toUpperCase(), pad, y); y += Math.round(23 * u); x.font = F(Math.round(16 * u), 'italic bold'); x.fillText(n.sci || '', pad, y); y += Math.round(26 * u); }
  /* W.I.S.H. on, its four lines stand for the facts: nothing is said twice */
  if (show.facts && !opt.wish) {
    x.font = F(Math.round(16 * u));
    (r.lines || []).forEach(function (l) { x.fillRect(pad + 2, y + Math.round(6 * u), Math.round(6 * u), Math.round(6 * u)); wrapText(x, l.t, aw - Math.round(18 * u)).forEach(function (t) { x.fillText(t, pad + Math.round(18 * u), y); y += Math.round(20 * u); }); y += Math.round(6 * u); });
    if (r.call) { x.font = F(Math.round(17 * u)); x.fillText('CALL ' + r.call.label + ' ' + r.call.n, pad, y); y += Math.round(26 * u); }
  }
  /* what it is tied to: the sightings revealed near it, and a case that worked elsewhere */
  var ties = linksOf(n, r);
  if (show.links && ties.length && art !== 'net') { x.font = F(Math.round(16 * u)); ties.forEach(function (o) { wrapText(x, '+ ' + o.label + (o.sub ? '  ' + o.sub : ''), aw).forEach(function (t) { x.fillText(t, pad, y); y += Math.round(19 * u); }); }); y += Math.round(6 * u); }
  if (n.data && n.data.length) { x.font = F(Math.round(14 * u)); wrapText(x, n.data.join(' · '), aw).forEach(function (t) { x.fillText(t, pad, y); y += Math.round(18 * u); }); y += Math.round(4 * u); }
  /* W.I.S.H. on: its lines as a poem between two rules, the letters never printed */
  if (opt.wish) { x.fillRect(pad, y, aw, Math.max(1, Math.round(2 * u))); y += Math.round(12 * u); x.font = F(Math.round(19 * u)); wishLines(n, r).forEach(function (l) { wrapText(x, l[1], aw).forEach(function (t) { x.fillText(t, pad, y); y += Math.round(23 * u); }); y += Math.round(8 * u); }); x.fillRect(pad, y, aw, Math.max(1, Math.round(2 * u))); y += Math.round(12 * u); }
  x.font = F(Math.round(14 * u)); x.fillText(ll(n.lat, n.lng) + '  ' + n.code, pad, y); y += Math.round(22 * u);
  return qrLib().then(function (Q) {
    if (Q && show.code) { try { var q = Q(0, 'L'); q.addData(noteURL(n)); q.make(); var c = q.getModuleCount(), m = Math.max(2, Math.floor(W * 0.34 / c)), ox = Math.round((W - c * m) / 2); for (var i = 0; i < c; i++) for (var j = 0; j < c; j++) if (q.isDark(i, j)) x.fillRect(ox + j * m, y + i * m, m, m); y += c * m + Math.round(10 * u); } catch (e) { /* no code */ } }
    y += Math.round(16 * u);
    var lowH = y;
    return Promise.all([art === 'net' ? null : boardArt || (photo ? loadImg(photo).catch(function () { return null; }) : null), n.icon ? loadImg(n.icon).catch(function () { return null; }) : null]).then(function (got) { var im = got[0], ic = got[1];
      var head = Math.round(40 * u), ph = Math.max(Math.round(aw * 0.6), Math.min(Math.round(aw * 1.3), lowH));
      var out = document.createElement('canvas'); out.width = W; out.height = head + ph + lowH; var o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, W, out.height); o.fillStyle = '#000'; o.textBaseline = 'top';
      o.font = F(Math.round(18 * u)); o.fillText('NOVEL.GLOBAL', pad, pad); var dt = when(n.at); o.font = F(Math.round(16 * u)); o.fillText(dt, W - pad - o.measureText(dt).width, pad + 2);
      var top = head, gk = null;
      if (art === 'net' || !im) netArt(o, n, r, pad, top + 8, aw, ph - 16);
      else if (art === 'pixel' || boardArt) {
        var pa = boardArt && boardArt.tagName === 'CANVAS' ? boardArt : pixelArt(im, 44, 2, 8, n.at % 997 + 3);
        var k = Math.min(aw / pa.width, ph / pa.height); o.imageSmoothingEnabled = false; o.drawImage(pa, pad + (aw - pa.width * k) / 2, top + (ph - pa.height * k) / 2, pa.width * k, pa.height * k);
      } else {
        var c2 = document.createElement('canvas'); c2.width = aw; c2.height = ph; var cx = c2.getContext('2d');
        var sc = Math.max(aw / im.naturalWidth, ph / im.naturalHeight); cx.drawImage(im, (aw - im.naturalWidth * sc) / 2, (ph - im.naturalHeight * sc) / 2, im.naturalWidth * sc, im.naturalHeight * sc);
        printReady(cx, aw, ph, window.CanvasDither, true); o.drawImage(c2, pad, top); if (printReady.how === 'grey') gk = [pad, top, aw, ph, o.getImageData(pad, top, aw, ph).data];
      }
      /* its icon, stamped in the corner of the art: pixel art, a pack's icon or a sprite of one's own */
      if (ic) { var iw = ic.naturalWidth || ic.width, ih = ic.naturalHeight || ic.height, sz = Math.round(aw * 0.26), kk = sz / Math.max(iw, ih), sw = Math.round(iw * kk), sh = Math.round(ih * kk), sx = pad + aw - sw - 8, sy = top + ph - sh - 8; o.fillStyle = '#fff'; o.fillRect(sx - 5, sy - 5, sw + 10, sh + 10); o.imageSmoothingEnabled = false; o.drawImage(ic, sx, sy, sw, sh); o.fillStyle = '#000'; }
      o.drawImage(Lc, 0, 0, W, lowH, 0, head + ph, W, lowH);
      var id = o.getImageData(0, 0, W, out.height), d = id.data; for (var k2 = 0; k2 < d.length; k2 += 4) { if (gk && keptGrey(gk, (k2 >> 2) % W, (k2 >> 2) / W | 0, d, k2)) continue; var v = d[k2] < 150 ? 0 : 255; d[k2] = d[k2 + 1] = d[k2 + 2] = v; d[k2 + 3] = 255; } o.putImageData(id, 0, 0);
      out.grey = !!gk; return out;
    });
  });
}
/* the sign: for the place itself, read from a step away. What it is, what to do, who to call, a code back to it.
   The public notice the field had none of: made where it was noticed, printed, taped up */
var SIGN = { young: 'FLEDGLINGS ON THE GROUND', hurt: 'INJURED WILDLIFE', dead: 'DO NOT TOUCH', heat: 'WATER OUT IN THE HEAT', water: 'KEEP THIS WATER CLEAN', swoop: 'SWOOPING BIRDS',
  snake: 'SNAKE ABOUT', litter: 'TAKE IT HOME', tree: 'LIFE IN THESE TREES', light: 'LIGHTS OFF AFTER 10 PM', cats: 'KEEP CATS IN', poison: 'NO BAITS HERE' };
function actions(s, k) { var all = String(s || '').match(/[^.!?]+[.!?]?/g) || []; return all.filter(function (x) { return !/\?\s*$/.test(x); }).slice(0, k || 2).map(function (x) { return x.trim(); }).join(' '); }
function signSlip(n, photo, r, W) {
  var F = function (px) { return 'bold ' + px + 'px "Courier New", Courier, monospace'; };
  var u = W / 512 * Math.min(1.2, styleNow().size || 1.3), pad = Math.round(W * 0.05), aw = W - pad * 2;
  var c = document.createElement('canvas'); c.width = W; c.height = 3000; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, 3000); x.textBaseline = 'top';
  var head = SIGN[n.issue] || (n.cn ? n.cn.toUpperCase() + ' LIVES HERE' : (n.say || 'NOTICED HERE').toUpperCase());
  x.font = F(Math.round(46 * u)); var hl = wrapText(x, head, aw); var bh = hl.length * Math.round(50 * u) + Math.round(30 * u);
  x.fillStyle = '#000'; x.fillRect(0, 0, W, bh); x.fillStyle = '#fff'; hl.forEach(function (l, i) { x.fillText(l, pad, Math.round(16 * u) + i * Math.round(50 * u)); });
  var y = bh + Math.round(18 * u); x.fillStyle = '#000';
  if (n.cn) { x.font = F(Math.round(24 * u)); var f = DB && DB.field.filter(function (z) { return z.id === n.sp; })[0]; x.fillText(n.cn.toUpperCase() + (f && f.brd && f.brd[M] === 'B' ? ' · NESTING NOW' : ''), pad, y); y += Math.round(36 * u); }
  var act = r.issue ? actions(r.issue.say, 2) : r.sp ? (r.sp.help || r.sp.aware) : n.say;
  if (act) { x.font = F(Math.round(26 * u)); wrapText(x, act, aw).forEach(function (l) { x.fillText(l, pad, y); y += Math.round(31 * u); }); y += Math.round(14 * u); }
  if (r.call) { var ch = Math.round(86 * u); x.lineWidth = Math.max(2, Math.round(4 * u)); x.strokeRect(pad, y, aw, ch); x.font = F(Math.round(18 * u)); x.fillText(r.call.label, pad + Math.round(14 * u), y + Math.round(12 * u)); x.font = F(Math.round(40 * u)); x.fillText(r.call.n, pad + Math.round(14 * u), y + Math.round(36 * u)); y += ch + Math.round(18 * u); }
  return Promise.all([photo ? loadImg(photo).catch(function () { return null; }) : null, qrLib()]).then(function (got) {
    var im = got[0], Q = got[1], side = Math.round(aw * 0.46), top = y, gs = null;
    if (im) { var p = document.createElement('canvas'); p.width = p.height = side; var px2 = p.getContext('2d'); var sc = Math.max(side / im.naturalWidth, side / im.naturalHeight); px2.drawImage(im, (side - im.naturalWidth * sc) / 2, (side - im.naturalHeight * sc) / 2, im.naturalWidth * sc, im.naturalHeight * sc); printReady(px2, side, side, window.CanvasDither, true); x.drawImage(p, pad, top); if (printReady.how === 'grey') gs = [pad, top, side, side, x.getImageData(pad, top, side, side).data]; }
    if (Q) { try { var q = Q(0, 'L'); q.addData(noteURL(n)); q.make(); var k = q.getModuleCount(), m = Math.max(2, Math.floor(side / k)), ox = im ? W - pad - k * m : Math.round((W - k * m) / 2); for (var i = 0; i < k; i++) for (var j = 0; j < k; j++) if (q.isDark(i, j)) x.fillRect(ox + j * m, top + i * m, m, m); } catch (e) { /* no code */ } }
    y = top + side + Math.round(16 * u); x.font = F(Math.round(15 * u)); x.fillText(when(n.at) + '  ' + ll(n.lat, n.lng) + '  ' + n.code, pad, y); y += Math.round(30 * u);
    var out = document.createElement('canvas'); out.width = W; out.height = y; var o = out.getContext('2d'); o.drawImage(c, 0, 0, W, y, 0, 0, W, y);
    var id = o.getImageData(0, 0, W, y), d = id.data; for (var z = 0; z < d.length; z += 4) { if (gs && keptGrey(gs, (z >> 2) % W, (z >> 2) / W | 0, d, z)) continue; var v = d[z] < 150 ? 0 : 255; d[z] = d[z + 1] = d[z + 2] = v; d[z + 3] = 255; } o.putImageData(id, 0, 0);
    out.grey = !!gs; return out;
  });
}
/* a dot of a grey photograph left as it was laid (g: [x, y, w, h, its pixels then]); anything drawn over it since is made solid */
function keptGrey(g, px, py, d, i) { if (px < g[0] || py < g[1] || px >= g[0] + g[2] || py >= g[1] + g[3]) return false; var j = ((py - g[1]) * g[2] + px - g[0]) * 4; if (g[4][j] !== d[i] || g[4][j + 1] !== d[i + 1]) return false; d[i + 3] = 255; return true; }
function linksOf(n, r) {
  var out = (n.seen || []).map(function (s) { return { label: s.cn, sub: far(s.d) }; });
  (r.rel || []).forEach(function (o) { if (o.brief && out.length < 4) out.push({ label: o.label, sub: o.sub }); else if (!o.brief && !(n.seen || []).length && out.length < 3) out.push({ label: o.label, sub: '' }); });
  return out.slice(0, 4);
}
/* the net as the art: this noticing and what it connects to, sticks and knots and hanging threads */
function netArt(x, n, r, ox, oy, w, h) {
  /* this noticing a shell at the top, what it connects to below it, each tied by a stick; black only, for the thermal head */
  var items = (r.rel || []).slice(0, 3), cx = ox + w / 2, cy = oy + h * 0.28;
  var pts = [[cx, cy]].concat(items.map(function (o, i) { var a = Math.PI * (0.18 + 0.64 * (items.length > 1 ? i / (items.length - 1) : 0.5)); return [cx - Math.cos(a) * w * 0.32, cy + Math.sin(a) * h * 0.46]; }));
  var pairs = items.map(function (o, i) { return [0, i + 1]; }); for (var i = 1; i < items.length; i++) pairs.push([i, i + 1]);
  /* a stick for each tie and nothing more: no frame, no swell, only what connects */
  x.strokeStyle = '#000'; x.lineWidth = 3; x.lineCap = 'round'; pairs.forEach(function (pr) { var a = pts[pr[0]], b = pts[pr[1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; x.beginPath(); x.moveTo(a[0] - dx / L * 10, a[1] - dy / L * 10); x.lineTo(b[0] + dx / L * 10, b[1] + dy / L * 10); x.stroke(); });
  x.fillStyle = '#000'; pts.forEach(function (p, i) { x.beginPath(); x.arc(p[0], p[1], i ? 7 : 11, 0, 7); x.fill(); });
  x.font = 'bold 16px "Courier New", monospace'; items.forEach(function (o, i) { var p = pts[i + 1]; var t = o.label.toUpperCase().slice(0, 18); var tw = x.measureText(t).width; x.fillStyle = '#fff'; var tx = Math.min(ox + w - tw, Math.max(ox, p[0] - tw / 2)); x.fillRect(tx - 3, p[1] + 14, tw + 6, 18); x.fillStyle = '#000'; x.fillText(t, tx, p[1] + 16); });
}
/* the print, small, for the touch screen: 72 dots wide, at most 150 tall (its top), one bit a dot, rows packed high bit first, as "w,h,base64" */
function thumbOf(cv) {
  try { var w = 72, h = Math.min(150, Math.round(cv.height * w / cv.width)), c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, cv.width, h * cv.width / w, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, rb = Math.ceil(w / 8), out = new Uint8Array(rb * h);
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) { var i = (yy * w + xx) * 4; if (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 < 140) out[yy * rb + (xx >> 3)] |= 0x80 >> (xx & 7); }
    var bin = ''; for (var k = 0; k < out.length; k++) bin += String.fromCharCode(out[k]); return w + ',' + h + ',' + btoa(bin);
  } catch (e) { return ''; }
}
/* the printer's speed, head parts and grey order from the quality set (thermal.js lays the dots, or the greys, out for the printer) */
function raster(cv) { var o = TH.opts(pq()); o.grey = !!(cv && cv.grey); return TH.raster(cv, o); }
/* iNaturalist through novel.global (stage 4), with a way round: when novel.global is turned away (iNaturalist limits the shared
   addresses Cloudflare asks from) or slow, the browser asks iNaturalist itself, as it did before */
(function () { var fetch0 = window.fetch.bind(window), DIRECT = 'https://api.inaturalist.org/v1/', left = 0;
  /* a question cut off because the page is being left is not a refusal: it is not asked again */
  ['beforeunload', 'pagehide'].forEach(function (n) { addEventListener(n, function () { left = Date.now(); }); });
  window.fetch = function (u, o) { var s = typeof u === 'string' ? u : ''; if (s.indexOf('/api/inat/') !== 0) return fetch0(u, o); var direct = function () { return fetch0(DIRECT + s.slice(10), o); };
    var o2 = Object.assign({}, o || {}); if (window.AbortSignal && AbortSignal.timeout) o2.signal = AbortSignal.timeout(8000);
    return fetch0(s, o2).then(function (r) { return r.ok ? r : direct(); }).catch(function (e) { if (Date.now() - left < 3000) throw e; return direct(); }); }; })();
function api(path, opt) {
  opt = opt || {}; opt.headers = { 'content-type': 'application/json' }; var hk = store.get('da.who.home', ''); if (/^[0-9a-f]{16}$/.test(hk)) opt.headers['x-home'] = hk;
  if (path === '/partners') { var ik = store.get('da.hm.key', ''); if (/^[A-Za-z0-9_-]{16,64}$/.test(ik)) opt.headers.authorization = 'Bearer ' + ik; }   /* a ghost island shows only to its own key */
  return fetch(API + path, opt).then(function (r) { if (r.status === 204) return null; return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || r.status); e.status = r.status; e.wait = j.wait; throw e; } homeTake(j); return j; }); });
}
/* a print refused for the minute between prints: WAIT and the seconds left */
function waitSay(e) { return e && e.wait ? 'WAIT ' + e.wait + 's' : 'WAIT'; }
var PRN = null, PRN_AT = 0;
/* the printers a piece can go to: novel.global's own and every one paired since (a partner's Pi), as heard in the last minute */
/* a poster on the wall printed again, by whoever is looking at it: its picture on the printer's dots, sent as a record (no new
   poster on the island) to the printer chosen on this phone */
function printAgain(src, was) {
  return Promise.all([printers(), loadImg(src), ditherLib()]).then(function (r) { var p = prnPick(r[0]); if (!p) throw { status: 400 };
    var cv = forPrint(r[1], +p.paper === 58 ? 384 : 512, r[2], true), body = { type: 'poster', again: String(was || '').slice(0, 12), lat: +map.lat.toFixed(4), lng: +map.lng.toFixed(4) };
    return send({ kind: 'record', code: code('a' + Date.now().toString(36) + Math.random()), body: JSON.stringify(body), lat: body.lat, lng: body.lng, dest: p.id, escpos: raster(cv), thumb: thumbOf(cv) }).then(function (j) { return j.job ? j.job.status : j.status; });
  });
}
function printers() { if (PRN && Date.now() - PRN_AT < 60e3) return Promise.resolve(PRN); return api('/partners').then(function (j) { PRN = ((j && j.partners) || []).filter(function (p) { return p.id === 'novelglobal' || p.paired || p.ghost; }); PRN_AT = Date.now(); return PRN; }).catch(function () { return PRN || []; }); }
/* a printer by a short name, wherever it is named: a name of one or two words whole, a longer one by its first */
function prnWord(p) { var w = String((p && (p.name || p.id)) || '').trim().split(/\s+/); return w.length <= 2 ? w.join(' ') : w[0]; }
/* the one a print goes to: the one chosen on this phone; else the first listening now; else novel.global's own, where it waits */
function envIsle() { var e = store.get('da.hm.env', ''), i = store.get('da.hm.visit', null) || store.get('da.hm.isle', null); return e === 'isle' && i && i.id ? i.id : ''; }
function prnKey() { var i = envIsle(); return i ? 'da.base.printer.' + i : 'da.base.printer'; }
function prnPick(list) { var last = store.get(prnKey(), ''), ei = envIsle(); return list.filter(function (p) { return p.id === last; })[0] || (ei && list.filter(function (p) { return p.id === ei; })[0]) || list.filter(function (p) { return p.ready; })[0] || list.filter(function (p) { return p.id === 'novelglobal'; })[0] || list[0] || null; }
/* the design stage: the receipt as it will print, the photograph its top half. A touch on it changes the art (photograph,
   pixels, the net); W.I.S.H. writes its four lines on; the printer; PRINT. Nothing else */
var ARTS = ['photo', 'pixel', 'net', 'sign'];
/* where a print is, as three dots: sent, seen and let through, printed. No words for it; its name on hover */
var PIP = { sending: 1, waiting: 1, held: 1, shown: 2, queued: 2, printing: 2, printed: 3 };
/* a print held for the printer's own screen has its own slow pulse (what to do said on hover); one refused or failed, its number,
   to pass on */
function pips(s, why) {
  if (s === 'outbox') return '<span class="pips wait" title="offline: sends when there is signal">●○○</span>';
  if (s === 'failed' || s === 'refused') return '<span class="pips x" title="' + esc(s + (why ? ': ' + why : '')) + '">✕' + (why && /^\d{3}/.test(why) ? '<small>' + why.slice(0, 3) + '</small>' : '') + '</span>';
  if (s === 'held') return '<span class="pips held" title="held: press it on the printer&#39;s screen">●●○</span>';
  var k = PIP[s] || 0; return '<span class="pips" title="' + esc(s || '') + '">' + '●●●'.slice(0, k) + '○○○'.slice(k) + '</span>';
}
/* the design stage: the receipt as it will print, the photograph its top half. A touch on it changes the art; the W.I.S.H. glyph
   writes its four lines on; the printer; print. Then the thread, where it shows whether or not a printer is on */
function stepS(n, boardArt, art) {
  dockOn('print');
  var photo = PHOTOS[n.id] || n.thumb || n.photoURL || '';
  var r = read({ id: n.id, say: n.say, tags: n.tags, spId: n.sp, lat: n.lat, lng: n.lng, wx: n.wx });
  var o = { art: art || (boardArt ? 'pixel' : photo ? 'photo' : 'net'), wish: !!n.wish };
  open('<div class="hd"><span>' + esc(n.code) + '</span><button class="x" aria-label="Close" title="Close">×</button></div>' +
    '<button class="slip" id="p-slip" aria-label="Change the art" title="Change the art"></button><div class="dots" id="p-dots"></div>' + (ICONS.length ? iconsRow(n.icon, 'p-ico') : '') +
    '<div class="stick-foot"><div class="ctl"><button class="g" id="p-wish" aria-pressed="false" aria-label="W.I.S.H." title="W.I.S.H.">' + glyph('wish') + '</button><select id="p-to" aria-label="Printer" title="Printer"><option value="">…</option></select></div>' +
    '<button class="go" id="p-send" aria-label="Print" title="Print">' + glyph('print') + '</button><div class="status" id="p-st"></div></div>');
  var cv = null, W = 512, sel = $('#p-to');
  var draw = function () {
    $('#p-dots').innerHTML = ARTS.map(function (a) { return '<button class="' + (a === o.art ? 'on' : '') + '" data-a="' + a + '" aria-label="' + a + '" title="' + a + '"><i></i></button>'; }).join('');
    $$('#p-dots button').forEach(function (b) { b.addEventListener('click', function () { o.art = b.dataset.a; draw(); }); });
    $('#p-wish').classList.toggle('on', o.wish); $('#p-wish').setAttribute('aria-pressed', String(o.wish));
    slip(n, photo, r, o, W, o.art === 'pixel' ? boardArt : null).then(function (c) { cv = c; var s = $('#p-slip'); if (s) { s.innerHTML = ''; s.appendChild(c); } });
  };
  $$('#p-ico [data-ic]').forEach(function (b) { b.addEventListener('click', function () { var ic = iconOf(b.dataset.ic); n.icon = n.icon === ic.src ? '' : ic.src; $$('#p-ico button').forEach(function (x) { x.classList.toggle('on', x === b && !!n.icon); }); saveNotes(); render(); draw(); }); });
  $('#p-slip').addEventListener('click', function () { o.art = ARTS[(ARTS.indexOf(o.art) + 1) % ARTS.length]; if (o.art === 'photo' && !photo) o.art = 'pixel'; if (o.art === 'pixel' && !photo && !boardArt) o.art = 'net'; draw(); });
  $('#p-wish').addEventListener('click', function () { o.wish = !o.wish; n.wish = o.wish; if (o.wish && !n.wishText) n.wishText = wishLines(n, r).map(function (l) { return l[1]; }); saveNotes(); draw(); });
  var pick = function () { var op = sel.options[sel.selectedIndex]; var P = (B.printers || {})[String((op && op.getAttribute('data-paper')) || '80')] || { dots: 512 }; W = P.dots - P.dots % 8; draw(); };
  printers().then(function (list) {
    var ps = list.filter(function (p) { return p.paired || p.id === (B.master && B.master.id); });
    if (!ps.length && B.master) ps = [{ id: B.master.id, name: B.master.n, paper: B.master.paper }];
    sel.innerHTML = ps.map(function (p) { return '<option value="' + esc(p.id) + '" data-paper="' + esc(p.paper) + '">' + (p.ready ? '● ' : '○ ') + esc(prnWord(p)) + '</option>'; }).join('');
    var p0 = prnPick(ps); if (p0) sel.value = p0.id;
    pick();
  });
  sel.addEventListener('change', function () { store.set('da.base.printer', sel.value); pick(); });
  $('#p-send').addEventListener('click', function () {
    var btn = $('#p-send'); if (btn.dataset.next) { wishSheet(n); return; }
    if (!cv || !sel.value) return; btn.disabled = true; var st = $('#p-st');
    var body = { type: 'noticed', lat: +n.lat.toFixed(4), lng: +n.lng.toFixed(4), text: n.say || '' };
    if (n.cn) { body.tx = { n: n.sci, cn: n.cn }; body.g = n.g; }
    if (n.tags && n.tags.length) body.tags = n.tags; if (n.issue) body.issue = n.issue; if (n.data && n.data.length) body.data = n.data;
    if (o.wish) body.wish = wishLines(n, r).map(function (l) { return l[1]; });
    var payload = { kind: 'record', code: n.code, body: JSON.stringify(body), lat: body.lat, lng: body.lng, dest: sel.value, escpos: raster(cv), thumb: thumbOf(cv) };
    if (PHOTOS[n.id]) payload.photo = PHOTOS[n.id];
    st.innerHTML = pips('sending');
    var after = function () { btn.disabled = false; btn.dataset.next = '1'; btn.innerHTML = '→'; btn.setAttribute('aria-label', 'Next'); btn.title = 'Next'; };
    if (window.AURA) AURA.keepNote(n, o.art);
    send(payload).then(function (j) {
      var s = j.job ? j.job.status : j.status; n.sent = { id: j.id, dest: sel.value, s: s }; saveNotes(); st.innerHTML = pips(s); follow(n, st); after();
    }).catch(function (e) {
      if (e.status) { st.innerHTML = pips('failed'); btn.disabled = false; return; }
      delete payload.full; delete payload.art; OUTBOX.push(payload); store.set('da.base.outbox', OUTBOX); n.sent = { s: 'outbox' }; saveNotes(); st.innerHTML = pips('outbox'); after();
    });
  });
  draw();
}
/* a noticing printed from anywhere: its record and its receipt, sent; offline it waits in the outbox. Resolves to its status */
/* is a person here (Cloudflare Turnstile)? Only once the site has a key; it asks for a tap only when it is unsure. Resolves to a token, or '' */
var SITE = null;
function siteOf() { return SITE || (SITE = fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })); }
/* a fresh start, when the site says so (its epoch changed on the approval page): everything this phone kept (posters, songs,
   tapes, drafts, its code) let go once, then the site opened again clean. A showcase code and an island's key stay; a phone meeting the
   site for the first time has nothing older to let go, so it only learns the epoch */
siteOf().then(function (s) { var e = s && s.epoch; if (!e) return; try { var had = localStorage.getItem('da.epoch'); if (had === e) return; if (had == null) { localStorage.setItem('da.epoch', e); return; } var ks = [];
  for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^(da\.|novelglobal)/.test(k) && k !== 'da.showcase' && k !== 'da.hm.key') ks.push(k); } ks.forEach(function (k) { localStorage.removeItem(k); });
  try { sessionStorage.clear(); indexedDB.deleteDatabase('novelglobal-kept'); } catch (er) { /* none kept */ } localStorage.setItem('da.epoch', e); if (ks.length) location.reload(); } catch (er) { /* as it was */ } });
function human() {
  return siteOf().then(function (s) { var k = s && s.cfsite; if (!k) return '';
    return new Promise(function (ok) {
      /* a challenge that never comes (a phone's keyboard over it, a blocked script) gives up after a while; one being answered is waited for */
      var tm = 0, wait = function (ms) { clearTimeout(tm); tm = setTimeout(function () { ok(''); }, ms); };
      wait(9000);
      var go = function () { var d = document.createElement('div'), id = null, done = function (t) { clearTimeout(tm); ok(t || ''); setTimeout(function () { try { window.turnstile.remove(id); } catch (e) { /* gone */ } d.remove(); }, 0); };
        d.className = 'ng-human'; document.body.appendChild(d);
        try { id = window.turnstile.render(d, { sitekey: k, appearance: 'interaction-only', retry: 'never', 'before-interactive-callback': function () { wait(90000); }, callback: done, 'error-callback': function () { done(''); }, 'timeout-callback': function () { done(''); } }); } catch (e) { done(''); } };
      if (window.turnstile) return go(); var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; sc.onload = go; sc.onerror = function () { ok(''); }; document.head.appendChild(sc);
    }); });
}
/* an upload's original file, as a data URL to send (up to 10 MB, a photograph of the usual kinds), else nothing */
function fileURL(f) { return new Promise(function (res) { if (!f || !f.size || f.size > 10e6 || !/^image\/(jpeg|png|webp|heic|heif|gif|avif)$/.test(f.type)) return res(''); try { var fr = new FileReader(); fr.onload = function () { res(String(fr.result || '')); }; fr.onerror = function () { res(''); }; fr.readAsDataURL(f); } catch (e) { res(''); } }); }
function sendNote(n, cv, dest, wishOn, mesh, full, art) {
  var r = read({ id: n.id, say: n.say, tags: n.tags, spId: n.sp, lat: n.lat, lng: n.lng, wx: n.wx });
  var body = { type: 'noticed', lat: +n.lat.toFixed(4), lng: +n.lng.toFixed(4), text: n.say || '' };
  if (n.cn) { body.tx = { n: n.sci, cn: n.cn }; body.g = n.g; }
  if (n.tags && n.tags.length) body.tags = n.tags; if (n.issue) body.issue = n.issue; if (n.data && n.data.length) body.data = n.data;
  if (wishOn) body.wish = wishLines(n, r).map(function (l) { return l[1]; });
  var payload = { kind: 'record', code: n.code, body: JSON.stringify(body), lat: body.lat, lng: body.lng, dest: dest };
  if (cv) { payload.escpos = raster(cv); payload.thumb = thumbOf(cv); } if (mesh) payload.mesh = String(mesh).slice(0, 200);
  if (PHOTOS[n.id] && cv) payload.photo = PHOTOS[n.id];
  var tries = 0, ask = (full || art) && (cv || !dest) ? Promise.all([siteOf(), full && full.size != null ? fileURL(full) : full]).then(function (g) { var s = g[0], fu = g[1]; if (s && s.media) { if (fu) payload.full = fu; if (art) payload.art = art; } }) : Promise.resolve(), go = function () { return send(payload).catch(function (e) { if (e.status || ++tries > 2) throw e; return new Promise(function (r) { setTimeout(r, tries * 2500); }).then(go); }); };
  return ask.then(go).then(function (j) { var s = j.job ? j.job.status : j.status; n.sent = { id: j.id, dest: dest, s: s }; saveNotes(); return s; }).catch(function (e) {
    if (e.status) { n.sent = { s: 'failed', why: e.status + ' ' + (e.message || '') }; saveNotes(); return 'failed'; } delete payload.full; delete payload.art; OUTBOX.push(payload); store.set('da.base.outbox', OUTBOX); n.sent = { s: 'outbox' }; saveNotes(); return 'outbox';
  });
}
/* a line for the local mesh alone: no print, sent on to every printer whose radio is on, which says it over Meshtastic. Resolves to its status */
function sendMesh(n, text) {
  var lat = +(+n.lat || 0).toFixed(4), lng = +(+n.lng || 0).toFixed(4);
  return send({ kind: 'record', code: n.code, body: JSON.stringify({ type: 'noticed', lat: lat, lng: lng, text: n.say || '' }), lat: lat, lng: lng, dest: 'mesh', mesh: String(text).slice(0, 200) })
    .then(function (j) { return j.job ? j.job.status : j.status || 'sent'; }).catch(function (e) { return e && e.status ? 'failed' : 'offline'; });
}
function download(cv, name) { var a = document.createElement('a'); a.download = name; a.target = '_blank'; a.rel = 'noopener'; a.href = cv.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove(); }
/* the moon as the clock. Its phase from where the sun and the moon are (the Almanac's short formulas: within a few hours), its
   lunation counted from the new moon of 6 January 2000. What this phone keeps is kept by moons; the date comes second */
var LUNA = 29.530588853 * 864e5, NEW0 = Date.UTC(2000, 0, 6, 18, 14), MOONS = ['new moon', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full moon', 'waning gibbous', 'last quarter', 'waning crescent'];
function moon(t) {
  t = t || Date.now(); var D = (t - Date.UTC(2000, 0, 1, 12)) / 864e5, r = Math.PI / 180;
  var lm = 218.316 + 13.176396 * D + 6.289 * Math.sin((134.963 + 13.064993 * D) * r), g = 357.529 + 0.98560028 * D, ls = 280.459 + 0.98564736 * D + 1.915 * Math.sin(g * r) + 0.020 * Math.sin(2 * g * r);
  var f = (((lm - ls) % 360) + 360) % 360 / 360, n = Math.round((t - NEW0) / LUNA - f), i = Math.floor(f * 8 + 0.5) % 8;
  return { n: n, f: f, age: f * 29.530588853, name: MOONS[i], i: i, lit: (1 - Math.cos(f * 2 * Math.PI)) / 2 };
}
/* the moon as it looks from a place: its lit part as a path round 0,0 of radius r. South of the equator a waxing moon is lit on
   its left; the terminator an ellipse as wide as the light is short of half */
function moonPath(f, lat, r) {
  var k = Math.cos(f * 2 * Math.PI), rx = Math.max(0.01, Math.abs(k) * r).toFixed(2), right = (f < 0.5) !== (+lat < 0);
  return right ? 'M0,' + -r + 'A' + r + ',' + r + ' 0 0 1 0,' + r + 'A' + rx + ',' + r + ' 0 0 ' + (k > 0 ? 0 : 1) + ' 0,' + -r + 'Z'
    : 'M0,' + -r + 'A' + r + ',' + r + ' 0 0 0 0,' + r + 'A' + rx + ',' + r + ' 0 0 ' + (k > 0 ? 1 : 0) + ' 0,' + -r + 'Z';
}
/* its name, and the month that places it: WAXING GIBBOUS · NOV 2026 */
var MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/* a moment as the moon it fell under: the disc and its light, small, the day and month beside it, its name for hover and touch */
function moonTag(t, lat) { var m = moon(t), d = new Date(t || Date.now()), nm = m.name.charAt(0).toUpperCase() + m.name.slice(1), la = isFinite(+lat) ? +lat : -37.8;
  return '<span class="mtag" data-moon="' + nm + '" data-tip="' + nm + '" aria-label="' + nm + ', ' + d.getDate() + ' ' + MON3[d.getMonth()] + ' ' + d.getFullYear() + '"><svg viewBox="-6 -6 12 12" aria-hidden="true"><circle r="5" fill="none" stroke="currentColor" stroke-width=".8"/><path d="' + moonPath(m.f, la, 5) + '" fill="currentColor"/></svg><b class="md">' + d.getDate() + ' ' + MON3[d.getMonth()] + ' ' + d.getFullYear() + '</b></span>'; }
function moonTip(t) { var d = new Date(t || Date.now()); return moon(t).name.toUpperCase() + ' · ' + MON3[d.getMonth()] + ' ' + d.getFullYear(); }
/* the moon a thing was made under, small in its corner: the disc a hairline, its light filled, the month beside it. On every print
   and every piece kept, unless switched off on the approval page (moonShow) */
var MOON_ON = true; siteOf().then(function (s) { if (s && s.moonShow === false) MOON_ON = false; });
function moonMark(x, cx, cy, r, ink, lat, t, words) {
  if (!MOON_ON || !x || !x.save) return; var m = moon(t); x.save(); x.translate(cx, cy); x.globalAlpha = 0.55; x.strokeStyle = x.fillStyle = ink || '#000'; x.lineWidth = Math.max(1, r / 9);
  x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); try { x.fill(new Path2D(moonPath(m.f, lat, r))); } catch (e) { /* no Path2D */ }
  if (words !== false) { var d = new Date(t || Date.now()); x.font = '500 ' + Math.round(r * 1.1) + 'px "Departure Mono", ui-monospace, Menlo, monospace'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(MON3[d.getMonth()] + ' ' + d.getFullYear(), -r * 1.8, 0); }
  x.restore();
}
/* how long ago, in moons: "this moon", "last moon", "3 moons ago" */
function moonsAgo(t) { var k = moon().n - moon(t).n; return k <= 0 ? 'this moon' : k === 1 ? 'last moon' : k + ' moons ago'; }
/* the briefs: short, for a world that keeps arriving. What heat, fire, flood and a changing planet ask of us here, said plainly,
   one at a time, turning with the days (heat and fire first in an El Niño, flood in a La Niña). On the booth's slip, in the
   intel, and on a new poster, where it can be deleted */
var BRIEFS = [
  ['heat', 'Heatwaves kill more Australians than any other natural hazard. Check on anyone living alone by midday.'],
  ['heat', 'Text a neighbour who lives alone the night before a 40° day. Agree a time to knock.'],
  ['heat', 'Above 40°, flying-foxes drop from their camps. Call Wildlife Victoria on 03 8400 7300 and keep your hands off them.'],
  ['heat', 'Put water out at three heights: ground, waist and high. A stick in each dish lets small animals climb out.'],
  ['heat', 'A parked car can be twice as hot inside as out within minutes. Children and pets come with you.'],
  ['heat', 'Leave a damp, shaded corner in the garden. Frogs, skinks and snails sit out the heat there.'],
  ['heat', 'Close the blinds before the sun reaches the glass. A room kept cool by 10 am stays cool longer.'],
  ['fire', 'Decide your leave trigger before summer: the rating, the hour, the road out.'],
  ['fire', 'On a Catastrophic day, leave the night before or early in the morning.'],
  ['fire', 'Pack a go bag now: medicines, documents, chargers, a P2 mask, pet carriers and food.'],
  ['fire', 'Keep a P2 mask with your keys. Smoke reaches the city long before a fire does.'],
  ['fire', 'Clear gutters and leaf litter in spring. Embers start most house fires.'],
  ['fire', 'Leave a bucket of water out during and after a fire. Animals escaping it come looking.'],
  ['flood', 'Turn around at a flooded road. Most flood deaths in Australia happen in cars.'],
  ['flood', 'Fifteen centimetres of moving water can knock you down; thirty can float a car.'],
  ['flood', 'Look up your flood map tonight. Water follows the old creek lines under the streets.'],
  ['flood', 'When the rain warning comes, lift medicines, power boards and pet beds up high.'],
  ['shift', 'Every El Niño now starts on a warmer ocean. Plan for hotter than the last summer you remember.'],
  ['shift', 'Write down what flowers early and what arrives late. Records like yours show where life is moving.'],
  ['shift', 'Leave fallen logs and leaf litter. In a dry year they hold the water, and the lives that need it.'],
  ['shift', 'Make one cool room, know one neighbour, keep one plan.'],
  ['shift', 'Notice first, then write what you want to happen.']];
/* one brief, the same for everyone on a given day (and step), leaning to heat and fire in an El Niño, to flood in a La Niña */
function brief(step, k) {
  var d = Math.floor(Date.now() / 864e5) + (step || 0) * 7 + (k || 0), o = window.NG && NG.outlookNow ? NG.outlookNow() : null, ph = o && o.phase ? String(o.phase) : '';
  var pool = /ni[nñ]o/i.test(ph) && !/la/i.test(ph) ? BRIEFS.filter(function (b) { return b[0] !== 'flood'; }) : /la ni/i.test(ph) ? BRIEFS.filter(function (b) { return b[0] !== 'fire'; }) : BRIEFS;
  return pool[d % pool.length][1];
}
/* each maker's kin: a species of here, and a mark, handed out by the site in turn (the first 64 makers a species each) */
var KIN = ['Irukandji', 'Blue-ringed octopus', 'Weedy seadragon', 'Port Jackson shark', 'Little penguin', 'Australian fur seal', 'Southern right whale', 'Burrunan dolphin',
  'Bluebottle', 'Biscuit star', 'Giant cuttlefish', 'Blue groper', 'Old wife', 'Sea hare', 'Spider crab', 'Pied oystercatcher', 'Crested tern', 'Hooded plover',
  'Short-tailed shearwater', 'Australasian gannet', 'Silver gull', 'Black swan', 'Australian pelican', 'Superb fairy-wren', 'Rainbow lorikeet', 'Laughing kookaburra',
  'Tawny frogmouth', 'Powerful owl', 'Australian magpie', 'Galah', 'Sulphur-crested cockatoo', 'Grey-headed flying-fox', 'Brushtail possum', 'Ringtail possum', 'Platypus',
  'Echidna', 'Eastern grey kangaroo', 'Swamp wallaby', 'Common wombat', 'Koala', 'Sugar glider', 'Growling grass frog', 'Brown tree frog', 'Blue-tongue lizard',
  'Eastern water dragon', 'Tiger snake', 'Golden sun moth', 'Bogong moth', 'Blue-banded bee', 'Common brown butterfly', 'Garden orb-weaver', 'Huntsman', 'Yabby',
  'Murray cod', 'River blackfish', 'Short-finned eel', 'River red gum', 'Golden wattle', 'Coast banksia', 'Common heath', 'Bull kelp', 'Eelgrass', 'Coast saltbush', 'Mangrove'];
function kin(k) { k = +k; if (!isFinite(k) || k < 0) return null; return { n: KIN[k % KIN.length], m: k % 12 }; }
/* this phone's three characters, made once: printed on what it makes, sent with it, and typed on another phone to carry on there */
var WHO_CH = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', WHO_RE = /^(?:[A-HJ-NP-Z2-9]{3}|[A-HJ-NP-Z2-9]{6})$/;
/* how long a new code is (3 or 6), as set on the approval page; kept here from the site's settings */
function codeLen() { return +store.get('da.codelen', 3) === 6 ? 6 : 3; }
siteOf().then(function (j) { if (j && (j.codeLen === 3 || j.codeLen === 6)) store.set('da.codelen', j.codeLen); });
siteOf().then(function () { isOpen(); });
/* kept for one moon from its last use (a send, a print, a poster, a code typed or scanned); unused for longer, this phone lets it go
   and makes a new one. The pass brings an old one back */
(function () { var old = store.get('da.me', ''); if (typeof old === 'string' && WHO_RE.test(old) && !store.get('da.who', '')) { store.set('da.who', old); store.set('da.who.at', +store.get('da.me.at', 0) || Date.now()); } })();
function meUsed() { store.set('da.who.at', Date.now()); }
function me() {
  var c = store.get('da.who', ''), at = +store.get('da.who.at', 0) || 0; var kp = +store.get('da.who.keep', 0) || 0; if (WHO_RE.test(c) && (kp ? Date.now() > kp : at && Date.now() - at > LUNA)) { store.set('da.who.keep', 0); store.set('da.who', ''); store.set('da.who.pass', 0); homeGo(); c = ''; }
  if (WHO_RE.test(c)) { if (!at) meUsed(); return c; } var n = codeLen(), r = new Uint8Array(n); try { crypto.getRandomValues(r); } catch (e) { for (var i = 0; i < n; i++) r[i] = Math.random() * 256 | 0; }
  /* letters and numbers both, never all one kind */
  for (var tries = 0; tries < 50; tries++) { c = ''; for (var j = 0; j < n; j++) c += WHO_CH[r[j] % 30]; if (/[A-Z]/.test(c) && /[2-9]/.test(c)) break; try { crypto.getRandomValues(r); } catch (e) { for (var i2 = 0; i2 < n; i2++) r[i2] = Math.random() * 256 | 0; } }
  store.set('da.who', c); meUsed(); return c;
}
/* the code's home key: handed to the phone that kept a pass on it; only with it does the site say where the code has been */
function homeGo() { store.set('da.who.home', ''); store.set('da.who.places', null); store.set('da.who.animal', null); store.set('da.who.mods', null); }
function homeQ() { var k = store.get('da.who.home', ''); return /^[0-9a-f]{16}$/.test(k) ? '?k=' + k : ''; }
function homeKept(j) { if (!j || !Array.isArray(j.stamps)) return; store.set('da.who.places', j.stamps.slice(0, 40)); store.set('da.who.mods', (j.mods || []).slice(0, 12)); if (!j.animal) store.set('da.who.animal', null); }
/* what the site hands back: the code's home key (once, to the first phone; or to the phone that holds it), and a pass won at an island */
function homeTake(j) { if (!j || typeof j !== 'object') return; if (typeof j.home === 'string' && /^[0-9a-f]{16}$/.test(j.home)) store.set('da.who.home', j.home);
  if (j.gift && j.gift.code) store.set('da.pass', { code: j.gift.code, island: j.gift.island, day: j.gift.day }); }
/* the animal: the code's second key, never shown to anyone else. Chosen (or given at random) where the home key is; a code and its animal open the home on any phone */
/* the islands a code made (ghosts kept with it): the first comes to this phone when it has none, so a code finds its island again */
function islesTake(j) { var l = j && Array.isArray(j.isles) ? j.isles.filter(function (x) { return x && /^[A-Za-z0-9_-]{16,64}$/.test(x.key || ''); }) : []; if (!l.length) return false;
  if (!store.get('da.hm.key', '')) { store.set('da.hm.key', l[0].key); try { window.dispatchEvent(new Event('ng-isle')); } catch (e) { /* old */ } return true; } return false; }
function islesFind() { var k = store.get('da.who.home', ''), w = me(); if (!k || !w || store.get('da.hm.key', '')) return Promise.resolve(false); return api('/home', { method: 'POST', body: JSON.stringify({ who: w, k: k }) }).then(islesTake, function () { return false; }); }
function animalOf() { var a = store.get('da.who.animal', null); return a == null || !isFinite(+a) ? null : +a; }
function animalSet(a) { var k = store.get('da.who.home', ''); if (!k) return Promise.reject(new Error('key')); return api('/home', { method: 'POST', body: JSON.stringify({ who: me(), k: k, animal: a == null ? undefined : +a }) }).then(function (j) { if (j && j.animal != null) store.set('da.who.animal', +j.animal); islesTake(j); return j && j.animal; }); }
function homeOpen(c, a) { c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!WHO_RE.test(c)) return Promise.reject(new Error('code'));
  return api('/home', { method: 'POST', body: JSON.stringify({ who: c, animal: +a }) }).then(function (j) { islesTake(j); return useCode(c).then(function () { store.set('da.who.home', j.home); store.set('da.who.animal', +a); proofAt = 0; return proof(); }); }); }
/* a pass for finishing an island's intro, where the island gives them so */
function giftIntro(island) { if (!island) return Promise.resolve(null); return api('/gift', { method: 'POST', body: JSON.stringify({ who: me(), island: island, why: 'intro' }) }).then(function (j) { if (j && j.code) store.set('da.pass', { code: j.code, island: j.island, day: j.day }); return j; }, function () { return null; }); }
function setMe(c) { c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!WHO_RE.test(c)) return false; if (c !== store.get('da.who', '')) homeGo(); store.set('da.who', c); store.set('da.who.pass', 1); meUsed(); return true; }
function mine() { meUsed(); return api('/mine/' + me()).then(function (j) { if (j && j.kin != null) store.set('da.kin', j.kin); return (j && j.mine) || []; }); }
/* a code typed from a print: this phone carries on as it, as far as it had got (asked of the site; offline, from where it is) */
function useCode(c) { if (!setMe(c)) return Promise.resolve(false); return api('/mine/' + me() + homeQ()).then(function (j) { homeKept(j); var lv = Math.max(+store.get('da.lv', 0) || 0, (j && j.lv) || 0, 1); store.set('da.lv', lv); store.set('da.who.ok', j && j.printed ? 1 : 0); store.set('da.who.via', (j && j.via) || ''); store.set('da.who.keep', (j && +j.keep) || 0); if (j && j.kin != null) store.set('da.kin', j.kin); try { window.dispatchEvent(new Event('ng-level')); } catch (e) { /* old */ } return true; }).catch(function () { if ((+store.get('da.lv', 0) || 0) < 1) store.set('da.lv', 1); try { window.dispatchEvent(new Event('ng-level')); } catch (e) { /* old */ } return true; }); }
/* is this phone's code one that was printed? asked of the island now and again (never makes a code); kept as da.who.ok */
var proofAt = 0;
/* ALL OPEN on the approval page: every phone may use everything (a code is made for it if it has none). It is kept apart from da.who.ok,
   which stays true only for a code a print or a pass proved: Proof of Presence is never given by ALL OPEN */
function isOpen() { return siteOf().then(function (j) { var o = !!(j && j.allOpen); store.set('da.open', o ? 1 : 0); if (o) me(); return o; }); }
function proof() { return isOpen().then(function (o) { return o || proof0(); }); }
function proof0() { var c = store.get('da.who', ''); if (!c || !WHO_RE.test(c) || Date.now() - proofAt < 60e3) return Promise.resolve(!!store.get('da.who.ok', 0)); proofAt = Date.now();
  return api('/mine/' + c + homeQ()).then(function (j) { homeKept(j); var ok = !!(j && j.printed); store.set('da.who.ok', ok ? 1 : 0); store.set('da.who.via', (j && j.via) || ''); if (j && j.keep) store.set('da.who.keep', +j.keep);
    /* what of theirs is already on the site, from whatever phone or the approval page: never offered to the island again */
    var sh = ((j && j.mine) || []).filter(function (m) { return m.shown; }).map(function (m) { return m.code; }); if (sh.length) { var L0 = store.get('da.live', []) || []; store.set('da.live', sh.concat(L0.filter(function (q) { return sh.indexOf(q) < 0; })).slice(0, 60)); } return ok; }).catch(function () { return !!store.get('da.who.ok', 0); }); }
function dropMine(id) { return api('/mine/' + me() + '/' + encodeURIComponent(id), { method: 'POST', body: '{}' }); }
/* sent with the code, and where its maker is (the page sets NG.stageOf): for the approval page, never the public */
function send(payload) { payload.who = payload.who || me(); payload.home = 1; if (!payload.isle && envIsle()) payload.isle = envIsle(); meUsed(); payload.lv = +store.get('da.lv', 0) || 0; if (!payload.from) payload.from = BTH ? 'booth' : document.getElementById('aura') ? 'novel.global' : 'base'; if (!payload.stage) { try { payload.stage = String(window.NG && NG.stageOf ? NG.stageOf() : '').slice(0, 60); } catch (e) { /* none */ } } return api('/stories', { method: 'POST', body: JSON.stringify(payload) }).then(function (j) { if (j && j.relay && j.relay.length) toast((j.only ? 'ONLY → ' : '→ ') + j.relay.map(function (r) { return String(r.name || r.id).toUpperCase(); }).join(' · ')); return j; }); }
/* where a print is now: asked again every few seconds while it is in view, and kept on the noticing */
function follow(n, el, k) {
  k = k || 0; if (k > 100 || !n.sent || !n.sent.id) return;
  setTimeout(function () { if (el && !document.contains(el)) return; api('/receipts/' + n.sent.id).then(function (j) { if (!j) return; var s = j.job ? j.job.status : j.status; n.sent.s = s; saveNotes(); if (el) el.innerHTML = pips(s, j.job && j.job.error); if (s !== 'printed' && s !== 'failed' && s !== 'refused') follow(n, el, k + 1); }).catch(function () { follow(n, el, k + 1); }); }, 9000);
}
function flush() {
  if (!OUTBOX.length || !navigator.onLine) return; var p = OUTBOX[0];
  send(p).then(function (j) { OUTBOX.shift(); store.set('da.base.outbox', OUTBOX); var n = NOTES.filter(function (x) { return x.code === p.code; })[0]; if (n) { n.sent = { id: j.id, dest: p.dest, s: j.job ? j.job.status : j.status }; saveNotes(); } flush(); })
    .catch(function (e) { if (e.status) { OUTBOX.shift(); store.set('da.base.outbox', OUTBOX); flush(); } });
}
addEventListener('online', flush);
/* the outbox is not left until the next visit: tried again every 20 seconds while there is anything in it, and when the page comes back */
setInterval(flush, 20000); document.addEventListener('visibilitychange', function () { if (!document.hidden) flush(); });
function allStories() { return NOTES.concat(SHARED).sort(function (a, b) { return b.at - a.at; }); }
/* a knot pressed, or a code opened: its thread */
function openNote(n) { net.focus = n; net.links = []; if (isFinite(n.lat)) focusOn(n.lat, n.lng, Math.max(map.z, 16)); cur = null; wishSheet(n); }
/* ───────── what is happening now, from the field list and the outlook: a line on the ground, the rest a press away ───────── */
function nowItems() {
  if (!DB) return []; var F = DB.field, out = [];
  var names = function (list, k) { return list.slice(0, k || 3).map(function (f) { return f.cn.replace(/^(Australian|Common|Eastern) /, ''); }).join(', '); };
  var nest = F.filter(function (f) { return f.brd && f.brd[M] === 'B' && f.st !== 'I' && /^(bird|parrot|owl|waterbird|raptor)$/.test(f.g); });
  /* the ones most met first; parrots' young leave the hollow before they can fly well */
  var rank = function (f) { return (COMMON.indexOf(f.id) >= 0 ? 2 : 0) + (/fledg|on the ground|grounded/i.test([f.note, f.aware, f.event, f.help].join(' ')) ? 1 : 0) + (f.g === 'parrot' ? 1 : 0); };
  nest.sort(function (a, b) { return rank(b) - rank(a); });
  var kinds = []; nest.forEach(function (f) { var w = f.cn.replace(/\(.*?\)/g, '').trim().split(' ').pop().toLowerCase(); w = /(ch|sh|s)$/.test(w) ? w + 'es' : w + 's'; if (kinds.indexOf(w) < 0) kinds.push(w); });
  if (nest.length) out.push({ k: 'YOUNG', t: 'Fledglings on the ground: ' + kinds.slice(0, 5).join(', ') + (kinds.length > 5 ? ' and ' + (kinds.length - 5) + ' more kinds' : '') + '. Usually fine: keep pets in, leave them be.', call: 'WILDLIFE' });
  var sw = F.filter(function (f) { return /swoop/i.test(f.event || '') && f.brd && f.brd[M] === 'B'; });
  if (sw.length) out.push({ k: 'SWOOPING', t: names(sw) + ' swooping near nests. Detour; walk the bike.' });
  var o = outlookNow(); if (o && o.win) out.push({ k: 'EL NIÑO', t: o.win.w.charAt(0) + o.win.w.slice(1).toLowerCase() + ': ' + o.win.why + (o.nino ? ' Niño 3.4 ' + o.nino + '.' : '') });
  var sn = F.filter(function (f) { return f.g === 'snake' && f.act && f.act[M] === 'A'; }); if (sn.length) out.push({ k: 'SNAKES', t: names(sn) + ' active. Keep to paths, dogs on a lead.', call: 'SNAKE' });
  var hp = F.filter(function (f) { return f.heat >= 3 && f.act && f.act[M] !== '.'; }); if (o && o.win && /HEAT|NIGHTS/.test(o.win.w) && hp.length) out.push({ k: 'HEAT', t: 'Hit hardest by heat: ' + names(hp) + '. Water out, shade kept.', call: 'WILDLIFE' });
  return out.slice(0, 4);
}
/* everything in season this month, read from each life's own event: a range of months, or a season by name */
var SEASONS = { spring: [8, 9, 10], summer: [11, 0, 1], autumn: [2, 3, 4], winter: [5, 6, 7] };
function inSeason(f) {
  var e = String(f.event || ''), m = e.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*[–-]\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/);
  if (m) { var a = MON.indexOf(m[1].toUpperCase()), b = MON.indexOf(m[2].toUpperCase()); return a <= b ? M >= a && M <= b : M >= a || M <= b; }
  var hit = false; for (var k in SEASONS) if (new RegExp('\\b' + k + '\\b', 'i').test(e) && SEASONS[k].indexOf(M) >= 0) hit = true;
  return hit && !(f.act && f.act[M] === '.');
}
function seasonNow() { return DB ? DB.field.filter(inSeason).sort(function (a, b) { return (COMMON.indexOf(b.id) >= 0) - (COMMON.indexOf(a.id) >= 0); }) : []; }
/* the small screen: What have you noticed?, then what is urgent this month, one at a time, crawling across. Pressed: the guide */
var oled = $('#oled'), oledI = 0, oledT = 0;
var URGENT = /YOUNG|SWOOP|SNAKE|HEAT|EL NIÑO/;
function nowTick() {
  var items = [{ k: 'novel.global', t: 'What have you noticed?' }].concat(nowItems(), seasonNow().slice(0, 3).map(function (f) { return { k: '◠', t: f.cn + ' · ' + f.event }; }));
  var i = oledI++ % items.length, it = items[i];
  /* the whole of it, still: what it is and what to do, small enough to keep, never crawling past */
  $('.l1', oled).innerHTML = '<b class="' + (URGENT.test(it.k) ? 'u' : '') + '">' + esc(it.k) + '</b><i>' + (i + 1) + '/' + items.length + '</i>';
  var l2 = $('.l2', oled); l2.innerHTML = '<span></span>'; var sp = $('span', l2);
  if (oledI === 1) glitch(sp, it.t, 900); else sp.textContent = it.t;
  clearTimeout(oledT); oledT = setTimeout(nowTick, oledI === 1 ? 5000 : 6000 + it.t.length * 70);
}
function helpHTML() {
  return '<div class="lbl">CALL</div><ul class="list">' + (B.contacts || []).map(function (c) { return '<li><a href="' + esc(c[2]) + '"><span>' + esc(c[1]) + '</span><small>' + esc(c[0]) + '</small></a></li>'; }).join('') + '</ul>' +
    (DB && DB.links ? '<div class="lbl">REPORT</div><ul class="list">' + DB.links.map(function (l) { return '<li><a href="' + esc(l[1]) + '" target="_blank" rel="noopener"><span>' + esc(l[0]) + '</span><small>↗</small></a></li>'; }).join('') + '</ul>' : '');
}

/* ───────── the guide: the long form. An index set out in full, nothing folded: now; if you find; who to call; in season;
   the neighbours, every kind of life met here; what worked elsewhere. One field searches it all ───────── */
var KINDS = { bird: 'Birds', parrot: 'Parrots', waterbird: 'Waterbirds', owl: 'Owls and frogmouths', raptor: 'Hawks and falcons', macropod: 'Kangaroos', possum: 'Possums', flyingfox: 'Flying-foxes',
  bat: 'Microbats', rodent: 'Rats and mice', fox: 'Foxes', cat: 'Cats', dog: 'Dogs', rabbit: 'Rabbits', lizard: 'Lizards', snake: 'Snakes', turtle: 'Turtles', frog: 'Frogs', butterfly: 'Butterflies',
  moth: 'Moths', bee: 'Bees', wasp: 'Wasps', fly: 'Flies', beetle: 'Beetles', bug: 'Bugs', spider: 'Spiders', orb: 'Orb-weavers', grasshopper: 'Grasshoppers', mantis: 'Mantises',
  dragonfly: 'Dragonflies', aquatic: 'Water life', snail: 'Snails and slugs', segmented: 'Worms' };
var THEMES = { heat: 'Heat', water: 'Water', pollinate: 'Pollinators', diversity: 'Living together', night: 'Night', food: 'Food', circular: 'Reuse', cats: 'Cats' };
var STATUS_OF = { N: 'Native', I: 'Introduced', T: 'Threatened', E: 'Uncommon here' };
function guideSheet(q) {
  open(head('guide') + '<div class="say-row"><span class="pr">&gt;</span><input id="q" class="find" type="search" autocomplete="off" aria-label="Search the guide"></div><div id="g-out"></div>', false, 'wide');
  var inp = $('#q'); inp.value = q || ''; if (!('ontouchstart' in window)) inp.focus();
  var paint = function () { var t = lower(inp.value.trim()); if (t === '2600') { whistle(); glitch($('.hd .hg'), 'TRUNK SEIZED', 900); } $('#g-out').innerHTML = t.length > 1 ? results(t) : index(); wireGuide(); };
  inp.addEventListener('input', paint); db().then(paint); paint();
}
function index() {
  /* each group folded, its name, its count and what it is about showing; only what is urgent now starts open */
  var sec = function (h, n, about, body, open) { return '<details class="sec"' + (open ? ' open' : '') + '><summary><h3>' + h + (n != null ? '<small>' + n + '</small>' : '') + '</h3>' + (about ? '<p class="about">' + about + '</p>' : '') + '</summary>' + body + '</details>'; };
  var h = '';
  var now = nowItems(); if (now.length) h += sec('Now', null, 'What is happening this month.', '<ul class="list">' + now.map(function (i) { return '<li class="urgent"><p><b>' + esc(i.k) + '</b> ' + esc(i.t) + '</p></li>'; }).join('') + '</ul>', true);
  h += sec('If you find', ISSUES.length, 'What to do, and who to call.', '<ul class="list">' + ISSUES.map(function (i) { var c = callOf(i.call); return '<li><button data-is="' + i.k + '"><span>' + esc(i.t.charAt(0) + i.t.slice(1).toLowerCase()) + '<span class="act">' + esc(actions(i.say, 1)) + '</span></span><small>' + (c ? esc(c.n) : '') + '</small></button></li>'; }).join('') + '</ul>');
  h += sec('Who to call', (B.contacts || []).length, '', '<ul class="list">' + (B.contacts || []).map(function (c) { return '<li><a href="' + esc(c[2]) + '"><span>' + esc(cap(c[1])) + '</span><small>' + esc(c[0]) + '</small></a></li>'; }).join('') + '</ul>');
  if (DB) {
    var sn = seasonNow(); h += sec('In season · ' + cap(MON[M]), sn.length, 'What to look out for now.', '<ul class="list">' + sn.slice(0, 14).map(function (f) { return '<li><button data-sp="' + esc(f.id) + '"><span>' + esc(f.cn) + '</span><small>' + esc(f.event) + '</small></button></li>'; }).join('') + '</ul>');
    var by = {}; DB.field.forEach(function (f) { (by[f.g] = by[f.g] || []).push(f); });
    h += sec('Neighbours', DB.field.length, 'Every life met between Brunswick and the city, by kind.', Object.keys(KINDS).filter(function (g) { return by[g]; }).map(function (g) {
      return '<details class="sub"><summary><h4>' + KINDS[g] + ' · ' + by[g].length + '</h4></summary><p class="names">' + by[g].map(function (f) { return '<button data-sp="' + esc(f.id) + '" title="' + esc(bars(f.act, f.brd)) + '">' + esc(f.cn) + '</button>'; }).join('') + '</p></details>';
    }).join(''));
    var th = {}; DB.briefs.forEach(function (b) { (th[b.th] = th[b.th] || []).push(b); });
    h += sec('What worked elsewhere', DB.briefs.length, 'What other places did, with their sources.', Object.keys(th).map(function (k) {
      return '<details class="sub"><summary><h4>' + esc(THEMES[k] || cap(k)) + ' · ' + th[k].length + '</h4></summary><ul class="list">' + th[k].map(function (b) { return caseLi(b); }).join('') + '</ul></details>';
    }).join(''));
  }
  return '<div class="idx">' + h + '</div>';
}
function results(t) {
  var res = [];
  ISSUES.forEach(function (i) { if (i.t.toLowerCase().indexOf(t) === 0 || i.re.test(t)) res.push({ s: 9, h: '<button data-is="' + i.k + '"><span>' + cap(i.t) + '</span><small>!</small></button>' }); });
  (B.contacts || []).forEach(function (c) { if (lower(c[1]).indexOf(t) >= 0) res.push({ s: 8, h: '<a href="' + esc(c[2]) + '"><span>' + esc(cap(c[1])) + '</span><small>' + esc(c[0]) + '</small></a>' }); });
  if (DB) {
    DB.field.forEach(function (f) { var s = lower(f.cn).indexOf(t) >= 0 ? 3 : lower(f.n).indexOf(t) >= 0 ? 2 : lower([f.g, KINDS[f.g], f.where, f.event].join(' ')).indexOf(t) >= 0 ? 1 : 0; if (s) res.push({ s: s, h: '<button data-sp="' + esc(f.id) + '"><span>' + esc(f.cn) + '</span><small>' + esc(KINDS[f.g] || f.g) + '</small></button>' }); });
    DB.briefs.forEach(function (b) { if (lower([b.t, b.i, b.city, b.th].join(' ')).indexOf(t) >= 0) res.push({ s: 0.5, h: caseIn(b) }); });
  }
  var stories = allStories().filter(function (n) { return !n.story && lower([n.say, n.cn, (n.tags || []).join(' '), (n.data || []).join(' ')].join(' ')).indexOf(t) >= 0; }).slice(0, 12);
  var thumbs = stories.length ? '<div class="strip">' + stories.map(function (n) { var pic = PHOTOS[n.id] || n.thumb || n.photoURL || n.icon || ''; return '<button data-st="' + esc(n.id) + '" style="' + (pic ? 'background-image:url(\'' + esc(pic) + '\')' : '') + '" aria-label="' + esc(n.say || n.cn || '') + '"><span>' + esc((n.cn || n.say || '').slice(0, 18)) + '</span></button>'; }).join('') + '</div>' : '';
  res.sort(function (a, b) { return b.s - a.s; });
  return thumbs + '<ul class="list">' + (res.slice(0, 40).map(function (r) { return '<li>' + r.h + '</li>'; }).join('') || '<li class="empty">—</li>') + '</ul>';
}
function wireGuide() {
  $$('#g-out [data-sp]').forEach(function (b) { b.addEventListener('click', function () { lifeSheet(b.dataset.sp); }); });
  $$('#g-out [data-is]').forEach(function (b) { b.addEventListener('click', function () { needSheet(b.dataset.is); }); });
  $$('#g-out [data-st]').forEach(function (b) { b.addEventListener('click', function () { var n = allStories().filter(function (x) { return x.id === b.dataset.st; })[0]; if (n) openNote(n); }); });
}
/* a case opens in place: what was done, its place and year, and its source last and small */
function caseLi(b, label, sub) { return '<li>' + caseIn(b, label, sub) + '</li>'; }
function caseIn(b, label, sub) { return '<details class="case"><summary><span>' + esc(label || b.t) + '</span><small>' + esc(sub || ((b.city || '') + ' ' + (b.yr || ''))) + '</small></summary>' + (b.fact ? '<p>' + esc(b.fact) + '</p>' : '') + (b.url ? '<a class="src" href="' + esc(b.url) + '" target="_blank" rel="noopener">' + esc((b.url.match(/^https?:\/\/(?:www\.)?([^/]+)/) || [])[1] || 'source') + ' ↗</a>' : '') + '</details>'; }
function bars(act, brd) { var s = ''; for (var i = 0; i < 12; i++) s += brd && brd[i] === 'B' ? '▾' : act && act[i] === 'A' ? '■' : act && act[i] === 'a' ? '▪' : '·'; return s; }
function monthsTable(f) {
  var row = function (label, fn) { var h = '<tr><th>' + label + '</th>'; for (var i = 0; i < 12; i++) h += '<td class="' + (i === M ? 'm ' : '') + fn(i) + '"></td>'; return h + '</tr>'; };
  var head = '<tr><th></th>' + MON.map(function (m, i) { return '<td class="' + (i === M ? 'm' : '') + '">' + m.charAt(0) + '</td>'; }).join('') + '</tr>';
  return '<table class="yr">' + head + row('Seen', function (i) { return f.act && f.act[i] === 'A' ? 'f2' : f.act && f.act[i] === 'a' ? 'f1' : ''; }) + row('Young', function (i) { return f.brd && f.brd[i] === 'B' ? 'f2' : ''; }) + '</table>';
}
function lifeSheet(id) {
  var f = DB.field.filter(function (x) { return x.id === id; })[0]; if (!f) return;
  var r = read({ id: 'q', say: '', tags: [], spId: id, lat: map.lat, lng: map.lng });
  var said = r.lines.map(function (l) { return l.t; }).join(' ');
  var lines = [f.aware, f.harm, f.help].filter(function (l) { return l && said.indexOf(l) < 0; });
  open('<div class="hd"><button class="back" aria-label="Back">←</button><span>' + esc(KINDS[f.g] || f.g) + '</span><button class="x" aria-label="Close">×</button></div>' +
    '<h2>' + esc(f.cn) + '</h2><p class="sci">' + esc(f.n) + '</p>' +
    '<dl class="spec"><dt>Status</dt><dd>' + esc(STATUS_OF[f.st] || f.st || '—') + '</dd><dt>Where</dt><dd>' + esc(f.where || '—') + '</dd>' + (f.event ? '<dt>Watch for</dt><dd>' + esc(f.event) + '</dd>' : '') + (f.heat ? '<dt>Heat</dt><dd>' + '■■■'.slice(0, f.heat) + '□□□'.slice(f.heat) + '</dd>' : '') + '</dl>' +
    monthsTable(f) + alertHTML(r) + '<ul class="plain">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
    (r.rel.length ? '<div class="lbl">Near it, now</div><ul class="list">' + r.rel.map(function (o) { return o.brief ? caseLi(o.brief, o.label, o.sub) : '<li><button data-sp="' + esc(o.id) + '"><span>' + esc(o.label) + '</span><small>' + esc(o.sub) + '</small></button></li>'; }).join('') + '</ul>' : '') +
    '<button type="button" class="spot-k' + (spotHas(f.id) ? ' on' : '') + '" data-spot-k aria-pressed="' + spotHas(f.id) + '">' + (spotHas(f.id) ? '✓ SPOTTED' : 'SPOTTED') + '</button>' +
    '<label class="cam sm solo" aria-label="Photograph one"><svg viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="18" width="48" height="34" rx="2"/><path d="M22 18l4-7h12l4 7"/><circle cx="32" cy="35" r="10"/></svg><input class="shot" type="file" accept="image/*" capture="environment"></label>', false, 'wide');
  backTo(); $$('#sheet [data-sp]').forEach(function (b) { b.addEventListener('click', function () { lifeSheet(b.dataset.sp); }); });
  var inp = $('.shot', sheet); inp.addEventListener('change', function () { onShot(inp.files[0]); });
  var sk = $('[data-spot-k]', sheet); if (sk) sk.addEventListener('click', function () { var on = spotSet(f.id, f.cn); sk.classList.toggle('on', on); sk.setAttribute('aria-pressed', String(on)); sk.textContent = on ? '✓ SPOTTED' : 'SPOTTED'; });
}
/* spotted: the same store the radio and the SPECIES LIST card keep (repo-static/spot.js) */
function spotHas(id) { try { return !!(JSON.parse(localStorage.getItem('da.spotted.v1') || '{}') || {})[id]; } catch (e) { return false; } }
function spotSet(id, cn) { var s = {}; try { s = JSON.parse(localStorage.getItem('da.spotted.v1') || '{}') || {}; } catch (e) { s = {}; } var on = !s[id]; if (on) s[id] = { cn: String(cn || id).slice(0, 60), at: Date.now(), lat: +map.lat.toFixed(3), lng: +map.lng.toFixed(3) }; else delete s[id];
  try { localStorage.setItem('da.spotted.v1', JSON.stringify(s)); } catch (e) { /* this visit only */ } return on; }
function needSheet(k) {
  var i = ISSUES.filter(function (x) { return x.k === k; })[0]; if (!i) return; var c = callOf(i.call);
  var lives = DB ? related(null, null, i).map(function (f) { return '<li><button data-sp="' + esc(f.id) + '"><span>' + esc(f.cn) + '</span><small>' + esc(KINDS[f.g] || f.g) + '</small></button></li>'; }).join('') : '';
  var cs = caseOf(null, i);
  open('<div class="hd"><button class="back" aria-label="Back">←</button><span>If you find</span><button class="x" aria-label="Close">×</button></div><h2>' + esc(i.t.charAt(0) + i.t.slice(1).toLowerCase()) + '</h2>' +
    '<div class="alert"><p>' + esc(i.say) + '</p>' + (c ? '<a class="call" href="' + esc(c.tel) + '"><b>' + esc(c.label) + '</b><span>' + esc(c.n) + '</span></a>' : '') + '</div>' +
    (lives ? '<div class="lbl">Most at stake now</div><ul class="list">' + lives + '</ul>' : '') +
    (cs ? '<div class="lbl">What worked elsewhere</div><ul class="list">' + caseLi(cs) + '</ul>' : ''), false, 'wide');
  backTo(); $$('#sheet [data-sp]').forEach(function (b) { b.addEventListener('click', function () { lifeSheet(b.dataset.sp); }); });
}
function backTo() { var b = $('#sheet .back'); if (b) b.addEventListener('click', function () { guideSheet(''); }); }

/* ───────── the map is a key: the ground, the knots, a touch to place one, and many at once: photographs, calls, icons ───────── */
/* ───────── the map is a key: the ground, what is about, everyone's noticings and one's own, the net between them. A touch on open
   ground places a noticing; + adds many at once: photographs, calls, icons ───────── */
var mapFrom = '', ME = null;
function locateMe(btn) {
  if (!navigator.geolocation) { if (btn) btn.classList.add('no'); return; } if (btn) btn.classList.add('wait');
  navigator.geolocation.getCurrentPosition(function (p) { ME = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy || 30 }; if (btn) { btn.classList.remove('wait'); btn.classList.add('on'); } moveTo(ME.lat, ME.lng, 17); },
    function () { if (btn) { btn.classList.remove('wait'); btn.classList.add('no'); setTimeout(function () { btn.classList.remove('no'); }, 1500); } }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
}
function mapOn(on) {
  if (on && PAGEHASH) mapFrom = PAGEHASH;
  document.body.classList.toggle('mapmode', on); $('#b-map').classList.toggle('on', on); if (on && !sheet.hidden) close(); if (on && ORB) ORB.quiet(); if (!on) { var f = mapFrom; mapFrom = ''; if (f) { location.hash = f; } else if (ORB) ORB.on(); } if (AC) droneSync();
  net.all = on; net.live = on; credit(); tipEl.hidden = true;
  if (on) { render(); db().then(function () { return Promise.all([loadShared(), loadLive(map.lat, map.lng)]); }).then(function () { var l = everything().filter(function (n) { return isFinite(n.lat) && dist(n, map) < 2500; }); if (l.length) fit(l); else render(); }); } else render();
}
function batch(files) {
  var list = Array.prototype.slice.call(files || []); if (!list.length) return; var done = 0;
  var added = [], add = function (n) { NOTES.unshift(n); added.push(n); done++; if (done === list.length) { saveNotes(); net.fresh = n.id; toast('+' + added.length); if (added.length) { fit(added); peek(added[0]); } else render(); } };
  list.forEach(function (file, k) {
    var base = { id: 'n' + Date.now().toString(36) + k, at: file.lastModified || Date.now(), lat: map.lat + (k % 5) * 0.0004, lng: map.lng + Math.floor(k / 5) * 0.0004, say: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), tags: [], mine: true };
    base.code = code(base.id);
    if (/^audio\//.test(file.type)) { base.tags = ['CALL']; base.call = 1; if (file.size < 300e3) { var fa = new FileReader(); fa.onload = function () { base.audio = fa.result; add(base); }; fa.onerror = function () { add(base); }; fa.readAsDataURL(file); } else { AUDIO[base.id] = URL.createObjectURL(file); add(base); } return; }
    if (!/^image\//.test(file.type)) { done++; if (done === list.length && added.length) { saveNotes(); fit(added); peek(added[0]); } return; }
    var icon = /svg/.test(file.type) || /icon|sticker|glyph/i.test(file.name);
    var fr = new FileReader(); fr.onload = function () {
      var ex = icon ? {} : exif(fr.result); var url = URL.createObjectURL(file);
      loadImg(url).then(function (im) {
        if (ex.lat != null) { base.lat = ex.lat; base.lng = ex.lng; } if (ex.t) base.at = ex.t;
        if (icon) { base.icon = shrink(im, 64, 0.9).replace('image/jpeg', 'image/jpeg'); base.tags = ['ICON']; } else { base.thumb = shrink(im, 220, 0.7); PHOTOS[base.id] = shrink(im, 900, 0.78); }
        URL.revokeObjectURL(url); add(base);
      }).catch(function () { done++; });
    };
    fr.readAsArrayBuffer(file.slice(0, 256 * 1024));
  });
}
var AUDIO = {};
/* a touch on open ground, with the map out: a noticing there, without a photograph */
function placeAt(lat, lng) { cur = { id: 'n' + Date.now().toString(36), at: Date.now(), photo: '', thumb: '', say: '', tags: [], mine: true, lat: lat, lng: lng, src: 'TAP' }; db(); stepW(); }

/* ───────── RADIO: the showcase and the emergency line. The numbers that matter on top; a four-track below, placed on like tape:
   arm a track, record, and every life the radar passes or the hand touches lands on the beat as a note of its kind; what is about
   below, as photographs. A song is kept, played back, and taken away as a sound file ───────── */
function loadShared() {
  return api('/stories').then(function (j) {
    WISHES = []; PIECES_SHARED = [];
    SHARED = ((j && j.stories) || []).map(function (s) {
      if (s.kind === 'record') { try { var d = JSON.parse(s.body);
        if (d.type === 'wish') { WISHES.push({ id: 's' + s.id, re: d.re, lines: d.lines || [], at: s.at }); return null; }
        if (d.type === 'piece') { if (s.photo) PIECES_SHARED.push({ src: API + '/photos/' + s.id, at: s.at }); return null; }
        if (!isFinite(+d.lat) || d.type === 'poster' || d.type === 'web') return null; return { id: 's' + s.id, code: s.code, at: s.at, lat: +d.lat, lng: +d.lng, say: d.text || '', cn: d.tx ? d.tx.cn : '', sci: d.tx ? d.tx.n : '', sp: '', g: d.g || '', issue: d.issue || '', tags: d.tags || [], data: d.data || [], wishText: d.wish || null, booth: d.type === 'booth', photoURL: s.photo ? API + '/photos/' + s.id : '', thumb: '' }; } catch (e) { return null; } }
      return null;
    }).filter(Boolean);
    if (DB) SHARED.forEach(function (x) { if (x.cn && !x.sp) { var f = DB.field.filter(function (ff) { return ff.cn === x.cn; })[0]; if (f) x.sp = f.id; } });
  }).catch(function () { /* no signal: what is here stands */ });
}
var WISHES = [];
var LIVE = [], liveAt = '';
var ICON_G = { Aves: 'bird', Mammalia: 'possum', Amphibia: 'frog', Reptilia: 'lizard', Insecta: 'bee', Arachnida: 'spider', Mollusca: 'snail', Plantae: 'plant', Fungi: 'plant', Actinopterygii: 'turtle' };
function loadLive(lat, lng) {
  var key = lat.toFixed(2) + ',' + lng.toFixed(2); if (liveAt === key) return Promise.resolve(LIVE);
  if (!B.inat) return Promise.resolve([]);
  var d1 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  return fetch(B.inat + '/observations?lat=' + lat.toFixed(4) + '&lng=' + lng.toFixed(4) + '&radius=2&per_page=80&order=desc&order_by=observed_on&photos=true&geoprivacy=open&d1=' + d1 + '&locale=en')
    .then(function (r) { return r.json(); }).then(function (j) {
      var got = ((j && j.results) || []).map(function (o) {
        var c = o.geojson && o.geojson.coordinates, tx = o.taxon || {}, ph = (o.photos || [])[0]; if (!c || !placedWell(o)) return null;
        return { id: 'i' + o.id, inat: o.id, live: true, lat: +c[1], lng: +c[0], cn: tx.preferred_common_name || tx.name || '', sci: tx.name || '', g: ICON_G[tx.iconic_taxon_name] || 'bird',
          at: Date.parse(o.time_observed_at || o.observed_on) || 0, photoURL: ph && ph.license_code ? String(ph.url).replace('square', 'small') : '', credit: ph ? ph.attribution || '' : '', url: o.uri || '' };
      }).filter(Boolean);
      var seen = {}; LIVE.forEach(function (x) { seen[x.id] = 1; }); got.forEach(function (x) { if (!seen[x.id]) LIVE.push(x); }); if (LIVE.length > 400) LIVE = LIVE.slice(-400);
      liveAt = key; return LIVE;
    }).catch(function () { return LIVE; });
}
var ago = function (t) { var d = (Date.now() - t) / 36e5; return d < 1 ? Math.max(1, Math.round(d * 60)) + ' min' : d < 48 ? Math.round(d) + ' h' : Math.round(d / 24) + ' d'; };
function everything() { return allStories().concat(LIVE).filter(function (n) { return !webSets().length || inSets(n.id) || (pathOn() && WEB.nodes[n.id]); }).sort(function (a, b) { return b.at - a.at; }); }
var radioWay = 'live', radioPaint = null;
function radioSheet(way) {
  dockOn('radio'); BACKTO = null; PAGE = function () { radioSheet(); }; PAGEHASH = 'radio';
  radioWay = way || radioWay; net.all = true; net.live = true; net.focus = null; net.links = [];
  open('<div class="pin">' + head('radio', '<span class="sp"></span><button class="g' + (WEB.rec === false ? '' : ' on') + '" id="r-rec" aria-label="Remember the path: each cell opened is tied into the web" title="Remember the path: each cell opened is tied into the web">' + glyph('trail') + '</button><button class="g mn" id="r-min" aria-label="Fold away, to see the map" title="Fold away, to see the map">–</button>') + '</div>' +
    '<div id="deck-wrap"></div>' +
    '<div class="seg" id="r-way"><button class="g" data-w="live" aria-label="What is about" title="What is about">' + glyph('tiles') + '</button><button class="g" data-w="sets" aria-label="Collections and the web" title="Collections and the web">' + glyph('jelly') + '</button><button class="g hi" data-w="help" aria-label="Help" title="Help">' + glyph('sos') + '</button></div>' +
    '<div class="chips" id="r-sets"></div><div id="r-body"></div>', true);
  deck($('#deck-wrap')); if (AC) droneSync();
  $('#r-rec').addEventListener('click', function () { WEB.rec = WEB.rec === false; this.classList.toggle('on', WEB.rec !== false); saveWeb(); });
  $('#r-min').addEventListener('click', function () { var m = !sheet.classList.contains('min'); sheet.classList.toggle('min', m); document.body.classList.toggle('sheetmin', m); this.textContent = m ? '+' : '–';
    /* what was centred above the sheet is centred on the whole screen, and back */
    var wide = innerWidth >= 760, d = (m ? -1 : 1) * (wide ? 220 : map.h * 0.3); if (wide) map.lng = ux(wx(map.lng, map.z) + d, map.z); else map.lat = uy(wy(map.lat, map.z) + d, map.z); render(); });
  $$('#r-way [data-w]').forEach(function (b) { b.classList.toggle('on', b.dataset.w === radioWay); b.addEventListener('click', function () { radioWay = b.dataset.w; $$('#r-way [data-w]').forEach(function (o) { o.classList.toggle('on', o === b); }); paint(); }); });
  var body = $('#r-body');
  var chips = function () {
    var el = $('#r-sets'); if (!el) return;
    el.innerHTML = (pathOn() && WEB.seq.length ? '<button id="r-pc" title="Hide your path">≈ your path <i>' + WEB.seq.length + '</i> ×</button>' : '') + webSets().map(function (s, i) { return '<button data-x="' + i + '" title="Take this set off">≈ ' + esc(s.t) + ' <i>' + s.ids.length + '</i> ×</button>'; }).join('');
    var pc = $('#r-pc'); if (pc) pc.addEventListener('click', function () { WEB.path = false; saveWeb(); paint(); render(); });
    $$('[data-x]', el).forEach(function (b) { b.addEventListener('click', function () { WEB.sets.splice(+b.dataset.x, 1); saveWeb(); paint(); render(); }); });
  };
  var paint = radioPaint = function () {
    if (!document.contains(body)) return; chips();
    if (radioWay === 'help') { body.innerHTML = '<ul class="list" style="margin-top:10px">' + nowItems().map(function (i) { return '<li class="urgent"><p><b>' + esc(i.k) + '</b> ' + esc(i.t) + '</p></li>'; }).join('') + '</ul>' + helpHTML(); render(); return; }
    if (radioWay === 'sets') {
      /* what will print or download: the web as it stands, drawn as it will be. Then every collection, each with its own shape;
         one touched is added to the web and kept, another touched adds to it, × takes one off */
      var sets = collections(), on = function (c) { return webSets().some(function (s) { return s.k === c.k; }); };
      var pathPts = WEB.seq.map(function (id) { return WEB.nodes[id]; }).filter(Boolean).map(function (n, i) { return { id: n.id, lat: n.lat, lng: n.lng, at: i, g: n.g }; });
      body.innerHTML = '<div class="art-pv" id="r-pv">' + ((pathOn() && WEB.seq.length) || webSets().length ? '<canvas></canvas>' : '<p class="empty">· · ·</p>') + '</div>' +
        '<div class="row"><button class="g" id="r-dl" aria-label="Download the web" title="Download the web">⇩</button><button class="g" id="r-pr" aria-label="Print the web" title="Print the web">' + glyph('print') + '</button><button class="g" id="r-cp" aria-label="Into PRINT, to compose" title="Into PRINT, to compose">→' + glyph('shop') + '</button><span id="r-pst"></span></div>' +
        '<ul class="list sets path"><li><button id="r-path" class="' + (pathOn() ? 'on' : '') + '">' + shapeSVG(pathPts) + '<span>Your path</span><small>' + WEB.seq.length + (pathOn() ? ' ✓' : ' +') + '</small></button>' + (WEB.seq.length ? '<button class="rm" id="r-path-x" aria-label="Clear your path" title="Clear your path">×</button>' : '') + '</li></ul>' +
        (sets.length ? '<ul class="list sets">' + sets.map(function (c, i) { return '<li><button data-c="' + i + '" class="' + (on(c) ? 'on' : '') + '">' + shapeSVG(c.pts) + '<span>' + esc(c.t) + '</span><small>' + c.ids.length + (on(c) ? ' ✓' : ' +') + '</small></button></li>'; }).join('') + '</ul>' : '<p class="empty">· · ·</p>');
      $$('[data-c]', body).forEach(function (b) { b.addEventListener('click', function () { var c = sets[+b.dataset.c]; if (on(c)) WEB.sets = webSets().filter(function (s) { return s.k !== c.k; }); else WEB.sets.push(c); saveWeb(); paint(); fit(everything()); sheet.scrollTop = 0; }); });
      $('#r-path').addEventListener('click', function () { WEB.path = !pathOn(); saveWeb(); paint(); render(); });
      var px0 = $('#r-path-x'); if (px0) sureTap(px0, function () { var was = JSON.stringify({ n: WEB.nodes, q: WEB.seq }); WEB.nodes = {}; WEB.seq = []; saveWeb(); paint(); render(); undoToast(function () { var w = JSON.parse(was); WEB.nodes = w.n; WEB.seq = w.q; saveWeb(); if (radioPaint) radioPaint(); render(); }); });
      var cv = $('#r-pv canvas'); if (cv) webArt({ S: 720, colour: true }).then(function (art) { if (!document.contains(cv)) return; cv.width = art.width; cv.height = art.height; cv.getContext('2d').drawImage(art, 0, 0); });
      $('#r-cp').addEventListener('click', function () { compAdd({ k: 'web' }); location.hash = 'print'; });
      $('#r-dl').addEventListener('click', function () { webArt({ S: 1600, colour: true }).then(function (art) { download(art, 'novel-global-web.png'); }); });
      $('#r-pr').addEventListener('click', function () { var st = $('#r-pst'); st.innerHTML = pips('sending'); webArt({ S: 512, colour: false }).then(function (art) {
        var id = 'w' + Date.now().toString(36), body2 = { type: 'web', lat: +map.lat.toFixed(4), lng: +map.lng.toFixed(4) };
        return send({ kind: 'record', code: code(id), body: JSON.stringify(body2), lat: body2.lat, lng: body2.lng, dest: 'novelglobal', escpos: raster(art), thumb: thumbOf(art) }).then(function (j) { var n = { sent: { id: j.id, s: j.job ? j.job.status : j.status } }; st.innerHTML = pips(n.sent.s); follow(n, st); });
      }).catch(function (e) { if (e && e.wait) st.textContent = waitSay(e); else st.innerHTML = pips(e && e.status ? 'failed' : 'outbox'); }); });
      render(); return;
    }
    /* the sixty newest, one's own always among them */
    var ev = everything(), own = ev.filter(function (n) { return n.mine; }).slice(0, 12), all = own.concat(ev.filter(function (n) { return !n.mine; }).slice(0, 60 - own.length)).sort(function (a, b) { return b.at - a.at; });
    body.innerHTML = all.length ? '<div class="tiles">' + all.map(function (n, i) { var pic = PHOTOS[n.id] || n.thumb || n.photoURL || n.icon || ''; return '<button data-i="' + i + '" id="t-' + esc(n.id) + '"' + (pic ? ' style="background-image:url(\'' + esc(pic) + '\')"' : '') + ' class="' + (n.mine ? 'mine' : '') + (WEB.nodes[n.id] ? ' seen' : '') + '" title="' + esc(nameOf(n) + ' · ' + ago(n.at)) + '"><span><i class="dot" style="background:' + toneOf(n) + '"></i>' + esc(nameOf(n)) + '</span></button>'; }).join('') + '</div>' : '<p class="empty">· · ·</p>';
    $$('.tiles button', body).forEach(function (b) { b.addEventListener('click', function () { var n = all[+b.dataset.i]; if (SEQ.rec && placeNote(n)) { lit(n); return; } peek(n); lit(n); }); });
    render();
  };
  paint();
  /* tuned to the last place noticed, else where the map is */
  var here = NOTES[0] && isFinite(NOTES[0].lat) && NOTES[0].mine !== false ? NOTES[0] : { lat: map.lat, lng: map.lng };
  db().then(function () { return Promise.all([loadShared(), loadLive(here.lat, here.lng)]); }).then(function () { paint(); if (!webSets().length) { var l = everything().filter(function (n) { return isFinite(n.lat) && dist(n, here) < 2500; }); if (l.length) fit(l); } else fit(everything()); });
}
/* collections: what was noticed and what is about, gathered by life, by need and by place. Each keeps its cells, so its shape
   stays drawable when what is about has moved on */
function collections() {
  var by = {}, add = function (k, t, n) { var c = by[k] = by[k] || { k: k, t: t, ids: [], pts: [] }; c.ids.push(n.id); if (isFinite(n.lat)) c.pts.push({ id: n.id, lat: +n.lat, lng: +n.lng, at: n.at || 0, cn: n.cn || '', g: gOf(n), mine: !!n.mine }); };
  allStories().concat(LIVE).forEach(function (n) {
    if (n.cn) add('sp:' + n.cn, n.cn, n);
    if (n.issue) { var i = ISSUES.filter(function (x) { return x.k === n.issue; })[0]; if (i) add('is:' + i.k, cap(i.t), n); }
    if (n.data && n.data[0]) add('pl:' + n.data[0], cap(n.data[0]), n);
  });
  return Object.keys(by).map(function (k) { return by[k]; }).filter(function (c) { return c.ids.length > 1; }).sort(function (a, b) { return b.ids.length - a.ids.length; }).slice(0, 30);
}
/* a set's own shape: its cells where they are, joined in the order they were seen, each in the tone of its kind */
function shapeSVG(pts) {
  pts = (pts || []).slice().sort(function (a, b) { return a.at - b.at; }); if (!pts.length) return '<svg class="shape" viewBox="0 0 60 36"></svg>';
  var la = pts.map(function (p) { return p.lat; }), lo = pts.map(function (p) { return p.lng; }), s = Math.min.apply(null, la), n = Math.max.apply(null, la), w = Math.min.apply(null, lo), e = Math.max.apply(null, lo);
  var k = Math.min(52 / ((e - w) || 1e-9), 28 / ((n - s) || 1e-9)), xy = pts.map(function (p) { return [4 + (p.lng - w) * k + (52 - (e - w) * k) / 2, 4 + (n - p.lat) * k + (28 - (n - s) * k) / 2]; });
  return '<svg class="shape" viewBox="0 0 60 36" aria-hidden="true"><polyline points="' + xy.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>' + xy.map(function (p, i) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="1.8" fill="' + (TONE[pts[i].g] || '#A89A86') + '"/>'; }).join('') + '</svg>';
}
/* the web as art, for the paper and the file: laid out by d3-force, so what is tied pulls together and what is not stands apart
   (each cell still drawn toward where it is), and drawn by hand with Rough.js, as the sticks of a chart are bent and lashed.
   Without either it is drawn plain, where things are */
var libP = {};
function lib(name, test) { if (test()) return Promise.resolve(true); if (!libP[name]) libP[name] = new Promise(function (res) { var sc = document.createElement('script'); sc.src = 'vendor/' + name + '.js'; sc.onload = function () { res(!!test()); }; sc.onerror = function () { res(false); }; document.head.appendChild(sc); }); return libP[name]; }
function webArt(o) {
  o = o || {}; var S = o.S || 1080, colour = o.colour !== false;
  return Promise.all([lib('d3-force', function () { return window.d3 && window.d3.forceSimulation; }), lib('rough', function () { return window.rough; })]).then(function () {
    var N = {}, add = function (p) { if (p && isFinite(p.lat) && !N[p.id]) N[p.id] = { id: p.id, lat: p.lat, lng: p.lng, cn: p.cn || '', g: p.g || 'bird', mine: !!p.mine, at: p.at || 0 }; };
    if (pathOn()) Object.keys(WEB.nodes).forEach(function (id) { add(WEB.nodes[id]); }); webSets().forEach(function (s) { (s.pts || []).forEach(add); });
    var nodes = Object.keys(N).map(function (k) { return N[k]; }).slice(-90), at = {}; nodes.forEach(function (n) { at[n.id] = n; });
    var links = (pathOn() ? webEdges() : []).filter(function (e) { return at[e[0]] && at[e[1]]; }).map(function (e) { return { source: e[0], target: e[1], k: e[2] }; });
    webSets().forEach(function (s) { var p = (s.pts || []).filter(function (q) { return at[q.id]; }).sort(function (a, b) { return a.at - b.at; }); for (var i = 1; i < p.length; i++) links.push({ source: p[i - 1].id, target: p[i].id, k: 'set' }); });
    var W = S, H = Math.round(S * 1.25), m = S * 0.1, c = document.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d');
    var ink = colour ? '#1E1A16' : '#000', paper = colour ? '#EDEBE4' : '#fff', stickC = colour ? '#8A6236' : '#000';
    x.fillStyle = paper; x.fillRect(0, 0, W, H);
    if (!nodes.length) return c;
    var la = nodes.map(function (n) { return n.lat; }), lo = nodes.map(function (n) { return n.lng; }), s0 = Math.min.apply(null, la), n0 = Math.max.apply(null, la) + 1e-6, w0 = Math.min.apply(null, lo), e0 = Math.max.apply(null, lo) + 1e-6;
    nodes.forEach(function (n) { n.gx = m + (n.lng - w0) / (e0 - w0) * (W - 2 * m); n.gy = m + (n0 - n.lat) / (n0 - s0) * (H - 2.6 * m); n.x = n.gx; n.y = n.gy; });
    var d3 = window.d3;
    if (d3 && d3.forceSimulation) {
      var sim = d3.forceSimulation(nodes).force('link', d3.forceLink(links).id(function (d) { return d.id; }).distance(function (l) { return S * (l.k === 'kin' ? 0.05 : l.k === 'trail' ? 0.09 : 0.12); }).strength(function (l) { return l.k === 'kin' ? 0.8 : 0.4; }))
        .force('charge', d3.forceManyBody().strength(-S * 0.04)).force('x', d3.forceX(function (d) { return d.gx; }).strength(0.06)).force('y', d3.forceY(function (d) { return d.gy; }).strength(0.06)).force('collide', d3.forceCollide(S * 0.012)).stop();
      for (var i = 0; i < 300; i++) sim.tick();
      var xs = nodes.map(function (n) { return n.x; }), ys = nodes.map(function (n) { return n.y; }), bx0 = Math.min.apply(null, xs), bx1 = Math.max.apply(null, xs), by0 = Math.min.apply(null, ys), by1 = Math.max.apply(null, ys), k = Math.min((W - 2 * m) / ((bx1 - bx0) || 1), (H - 2.6 * m) / ((by1 - by0) || 1));
      nodes.forEach(function (n) { n.x = m + (n.x - bx0) * k + ((W - 2 * m) - (bx1 - bx0) * k) / 2; n.y = m + (n.y - by0) * k; });
    }
    var rc = window.rough ? window.rough.canvas(c) : null, seed = 7, lw = S / 600;
    var line = function (a, b, w, bow) { if (rc) rc.line(a.x, a.y, b.x, b.y, { stroke: stickC, strokeWidth: w * lw, roughness: 1.3, bowing: bow, seed: seed++ }); else { x.strokeStyle = stickC; x.lineWidth = w * lw; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke(); } };
    links.forEach(function (l) { var a = typeof l.source === 'object' ? l.source : at[l.source], b = typeof l.target === 'object' ? l.target : at[l.target]; if (a && b) line(a, b, l.k === 'kin' ? 2.2 : l.k === 'set' ? 1.6 : 1.2, l.k === 'kin' ? 3 : 0.8); });
    /* an irukandji over each four of a life: a box bell, four tentacles */
    irukandji(nodes).forEach(function (J) {
      var g = J.ns, xs = g.map(function (n) { return n.x; }), ys = g.map(function (n) { return n.y; }), cx = xs.reduce(function (a, b) { return a + b; }, 0) / 4, spread = Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys));
      var rr = Math.max(S * 0.02, Math.min(S * 0.07, spread * 0.22)), base = Math.min.apply(null, ys) - S * 0.03, tone = colour ? (TONE[g[0].g] || '#A89A86') : '#000';
      var bell = 'M' + (cx - rr) + ' ' + base + 'C' + (cx - rr) + ' ' + (base - rr * 1.45) + ' ' + (cx + rr) + ' ' + (base - rr * 1.45) + ' ' + (cx + rr) + ' ' + base + 'Z';
      if (rc) rc.path(bell, { stroke: stickC, strokeWidth: 1.4 * lw, fill: tone, fillStyle: colour ? 'solid' : 'hachure', hachureGap: 4 * lw, roughness: 1, seed: seed++ });
      x.strokeStyle = stickC; x.lineWidth = 1.1 * lw; x.setLineDash([1, 4 * lw]); g.slice().sort(function (a, b) { return a.x - b.x; }).forEach(function (n, q) { var sx = cx + rr * (-0.75 + 0.5 * q); x.beginPath(); x.moveTo(sx, base); x.lineTo(n.x, n.y); x.stroke(); }); x.setLineDash([]);
    });
    nodes.forEach(function (n) { var r = (n.mine ? 7 : 5) * lw, tone = colour ? (TONE[n.g] || '#A89A86') : '#000'; if (rc) rc.circle(n.x, n.y, r * 2, { fill: tone, fillStyle: 'solid', stroke: ink, strokeWidth: 0.8 * lw, roughness: 0.6, seed: seed++ }); else { x.fillStyle = tone; x.beginPath(); x.arc(n.x, n.y, r, 0, 7); x.fill(); } });
    x.fillStyle = ink; x.font = Math.round(S * 0.022) + 'px ui-monospace, Menlo, monospace'; x.textBaseline = 'alphabetic';
    var cap1 = nodes.length + ' · ' + links.length + ' · ' + when(Date.now()), cap2 = 'novel.global';
    x.fillText(webSets().map(function (s) { return s.t; }).join(' · ').slice(0, 60), m, H - m * 0.9); x.fillText(cap1, m, H - m * 0.55); x.fillText(cap2, W - m - x.measureText(cap2).width, H - m * 0.55);
    return c;
  });
}
/* fit a list into the strip of map a wide sheet leaves on the left */
function fitBeside(list, w) {
  if (w < 160) { render(); return; } var la = list.map(function (n) { return n.lat; }), lo = list.map(function (n) { return n.lng; });
  var s = Math.min.apply(null, la), nn = Math.max.apply(null, la), we = Math.min.apply(null, lo), e = Math.max.apply(null, lo), z = 17;
  while (z > 11 && (wx(e, z) - wx(we, z) > w * 0.7 || wy(s, z) - wy(nn, z) > map.h * 0.6)) z--;
  map.z = z; var cx = (wx(we, z) + wx(e, z)) / 2 + (innerWidth / 2 - w / 2), cy = (wy(s, z) + wy(nn, z)) / 2 + 20; map.lat = uy(cy, z); map.lng = ux(cx, z); render();
}
function fit(list) {
  list = list.filter(function (n) { return isFinite(n.lat); }); if (!list.length) return;
  var la = list.map(function (n) { return n.lat; }), lo = list.map(function (n) { return n.lng; });
  var s = Math.min.apply(null, la), nn = Math.max.apply(null, la), w = Math.min.apply(null, lo), e = Math.max.apply(null, lo);
  var wide = innerWidth >= 760; var z = 17; while (z > 11 && (wx(e, z) - wx(w, z) > (wide ? map.w - 520 : map.w * 0.8) || wy(s, z) - wy(nn, z) > (wide ? map.h * 0.7 : map.h * 0.28))) z--;
  focusOn((s + nn) / 2, (w + e) / 2, z);
}

/* ───────── the sound, after the Akira soundtrack's gamelan, jegog, chant and kecak: five voices made in the browser, tuned to pelog
   or slendro, through a dark room ───────── */
var AC = null;
/* an old phone or tablet (few cores, little memory, or no audio worklets): the sound made lighter everywhere, so it does not stutter */
var LITE = (function () { try { var n = navigator.hardwareConcurrency || 2, m = navigator.deviceMemory || 4; return n <= 4 || m <= 2 || !window.AudioWorkletNode; } catch (e) { return false; } })();
function newAC() { var A = window.AudioContext || window.webkitAudioContext; try { return new A({ latencyHint: 'playback' }); } catch (e) { return new A(); } }
function ac() { if (!AC) { playback(); AC = newAC(); } AC_USE = Date.now(); if (AC.state !== 'running') AC.resume().catch(function () {}); return AC; }
/* the drones only ever go quiet, so this sound stays awake under everything, and a phone then runs it beside the studio's own
   sound and stutters. With both drones down, nothing of the aura playing and nothing asked of it for a while, it is put to sleep;
   the next sound asked for wakes it */
var AC_USE = 0, AC_ON = {};
addEventListener('ng-sound', function (e) { var d = e.detail || {}; if (d.k) { if (d.on) AC_ON[d.k] = 1; else delete AC_ON[d.k]; } AC_USE = Date.now(); });
setInterval(function () { if (!AC || AC.state !== 'running' || window.__hum || window.__auraHum || Object.keys(AC_ON).length || Date.now() - AC_USE < 8000) return; AC.suspend().catch(function () {}); }, 3000);
/* a phone's camera (the booth's photo) turns its sound over to recording, and on an iPhone, whichever browser, the page's sound can stay
   silent or suspended after: asked back to playing, and woken again on the next touch and each return to the page */
function playback() { try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* not here */ } }
function soundBack() { playback(); if (AC && AC.state !== 'running' && AC.state !== 'closed') AC.resume().catch(function () {}); }
['pointerdown', 'touchend', 'keydown'].forEach(function (k) { addEventListener(k, soundBack, { capture: true, passive: true }); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) soundBack(); }); addEventListener('focus', soundBack); addEventListener('pageshow', soundBack);
var SCALES = { pelog: [0, 1, 3, 7, 8], slendro: [0, 2.4, 4.8, 7.2, 9.6] };
function noiseBuf(c) { if (c.__nb) return c.__nb; var b = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate), d = b.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; c.__nb = b; return b; }
function env(c, g, t, peak, a, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function noiseHit(c, out, t, freq, dec, v) { var s = c.createBufferSource(); s.buffer = noiseBuf(c); var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 1.4; var g = c.createGain(); env(c, g, t, v, 0.002, dec); s.connect(bp); bp.connect(g); g.connect(out); s.start(t); s.stop(t + dec + 0.05); }
function osc(c, out, type, f, t, peak, a, dec, det) { var o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; if (det) o.detune.value = det; env(c, g, t, peak, a, dec); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + dec + 0.05); return o; }
/* ───────── the voices, recast for space (after Enya's layered rooms and the Geinoh Yamashirogumi gamelan and choirs of Akira):
   nothing starts with a click, everything rings out long and is carried into a wide room ───────── */
function swell(c, g, t, peak, a, hold, rel) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.setValueAtTime(Math.max(0.0002, peak), t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel); }
var INS = {
  /* paired bronze, tuned a few beats apart as Balinese pairs are (ombak), so every note shimmers; a soft mallet, a long ring */
  gamelan: { g: '◇', base: 392, fn: function (c, out, t, f, L, v) { [[1, 1, 4.6], [2.01, 0.32, 2.6], [2.76, 0.42, 3.1], [4.07, 0.16, 1.3], [5.43, 0.1, 0.9]].forEach(function (p) { [0, 3.6].forEach(function (b) { osc(c, out, 'sine', f * p[0] + b, t, v * p[1] * 0.05, 0.014, p[2] * (0.6 + 0.4 * L)); }); }); } },
  /* bamboo bass: round, warm, a breath of knock */
  jegog: { g: '‖', base: 98, fn: function (c, out, t, f, L, v) { osc(c, out, 'sine', f, t, v * 0.3, 0.016, 2.6 * (0.6 + 0.4 * L)); osc(c, out, 'sine', f * 2, t, v * 0.07, 0.02, 1.4 * L + 0.4); osc(c, out, 'triangle', f * 3, t, v * 0.025, 0.02, 0.7); noiseHit(c, out, t, 420, 0.04, v * 0.05); } },
  /* a choir on 'ah': three voices a few cents apart through the vowel's formants, rising slowly and fading long */
  voice: { g: '∿', base: 196, fn: function (c, out, t, f, L, v) {
    var d = 0.9 + 1.6 * L, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000; lp.connect(g); g.connect(out);
    var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 4.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.0035, t + 0.7); lfo.connect(lg);
    [[730, 3.5, 1], [1090, 4, 0.5], [2440, 6, 0.22]].forEach(function (F) { var bp = c.createBiquadFilter(), bg = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = F[0] * (f > 260 ? 1.08 : 1); bp.Q.value = F[1]; bg.gain.value = F[2]; bp.connect(bg); bg.connect(lp); [-9, 0, 9].forEach(function (ct) { var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = ct; lg.connect(o.frequency); o.connect(bp); o.start(t); o.stop(t + d + 1.8); }); });
    swell(c, g, t, v * 0.09, 0.55, d * 0.5, 1.6); lfo.start(t); lfo.stop(t + d + 1.8); } },
  /* a harp, plucked: each harmonic dying faster than the one below, as a string does */
  harp: { g: '⌇', base: 262, fn: function (c, out, t, f, L, v) { for (var n = 1; n <= 6; n++) osc(c, out, n % 2 ? 'sine' : 'triangle', f * n, t, v * 0.085 / Math.pow(n, 1.35), 0.005, (2.4 / Math.pow(n, 0.65)) * (0.6 + 0.4 * L), (n - 1) * 1.5); } },
  /* kecak, breathed rather than barked */
  chak: { g: '⁘', base: 0, fn: function (c, out, t, f, L, v) { var s = c.createBufferSource(); s.buffer = noiseBuf(c); var bp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = 900 + f * 0.4; bp.Q.value = 1.2; lp.type = 'lowpass'; lp.frequency.value = 2200; env(c, g, t, v * 0.32, 0.012, 0.09 + 0.08 * L); s.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out); s.start(t); s.stop(t + 0.4); } },
  /* a soft drum, felt more than heard */
  taiko: { g: '◉', base: 55, fn: function (c, out, t, f, L, v) { var o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12); env(c, g, t, v * 0.5, 0.008, 0.7 * L + 0.4); o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.6); noiseHit(c, out, t, 160, 0.06, v * 0.08); } }
};
var INS_K = ['gamelan', 'jegog', 'voice', 'harp', 'chak', 'taiko'];
/* the room every voice goes into. Freeverb (livejs/freeverb, after Tone.js) for a long soft hall, a slow chorus to widen it, Tuna's
   ping-pong delay to carry each note across; warmed below, softened above, gently held together. Until they load (or offline without
   them) a convolved room of its own stands in. The input is fixed, so what is behind it can be swapped once they arrive */
var soundP = null;
function soundLibs() { if (!soundP) soundP = Promise.all([lib('freeverb', function () { return window.Freeverb; }), lib('tuna', function () { return window.Tuna; })]).then(function () { if (AC && AC.__bus) room(AC); return true; }); return soundP; }
function room(c) {
  var m = c.__bus; if (!m) return; try { m.disconnect(); } catch (e) { /* first time */ }
  var lo = c.createBiquadFilter(), hi = c.createBiquadFilter(), comp = c.createDynamicsCompressor(), out = c.createGain();
  lo.type = 'lowshelf'; lo.frequency.value = 220; lo.gain.value = 2; hi.type = 'highshelf'; hi.frequency.value = 5200; hi.gain.value = -6;
  comp.threshold.value = -20; comp.ratio.value = 2.5; comp.knee.value = 24; comp.attack.value = 0.02; comp.release.value = 0.4; out.gain.value = 0.9;
  /* last, a limiter: the loudest moments are held just under full scale, so nothing ever clips into static */
  var lim = c.__lim; if (!lim) { lim = c.__lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15; lim.connect(c.destination); }
  m.connect(lo); lo.connect(hi); comp.connect(out); out.gain.value = 0.82; out.connect(lim);
  var dry = c.createGain(); dry.gain.value = 0.62; hi.connect(dry); dry.connect(comp);
  var T = window.Tuna && new window.Tuna(c), fv = window.Freeverb && window.Freeverb(c);
  /* the chorus, native: two short delays swayed slowly and out of step, one to each side */
  var mg = c.createChannelMerger(2); [[0.33, 0, 0.0062], [0.27, 1, 0.0081]].forEach(function (q) { var dl = c.createDelay(0.05), lf = c.createOscillator(), lg = c.createGain(), wg = c.createGain(); dl.delayTime.value = q[2]; lf.frequency.value = q[0]; lg.gain.value = 0.0022; lf.connect(lg); lg.connect(dl.delayTime); wg.gain.value = 0.32; hi.connect(dl); dl.connect(wg); wg.connect(mg, 0, q[1]); lf.start(); });
  mg.connect(comp);
  if (T) { try { var pp = new T.PingPongDelay({ wetLevel: 0.2, feedback: 0.42, delayTimeLeft: 375, delayTimeRight: 250 }); hi.connect(pp.input); pp.connect(comp); } catch (e) { T = null; } }
  var rg = c.createGain(); rg.gain.value = 0.48; rg.connect(comp);
  if (fv) { fv.roomSize = 0.88; fv.dampening = 2600; fv.wet.value = 1; fv.dry.value = 0; var pre = c.createDelay(0.1); pre.delayTime.value = 0.03; hi.connect(pre); pre.connect(fv); fv.connect(rg); }
  else { var rv = c.createConvolver(), n = Math.floor(c.sampleRate * 4.8), ir = c.createBuffer(2, n, c.sampleRate);
    for (var ch2 = 0; ch2 < 2; ch2++) { var d = ir.getChannelData(ch2), y = 0; for (var i = 0; i < n; i++) { var k = Math.exp(-i / n * 3.2 * (1 + i / n)), a = 0.25 + 0.7 * (1 - i / n); y = y * (1 - a) + (Math.random() * 2 - 1) * a; d[i] = y * k * (i < c.sampleRate * 0.025 ? i / (c.sampleRate * 0.025) : 1); } }
    rv.buffer = ir; hi.connect(rv); rv.connect(rg); }
  c.__room = { tuna: !!T, freeverb: !!fv };
}
function bus(c) { if (c.__bus) return c.__bus; c.__bus = c.createGain(); c.__bus.gain.value = 0.96; room(c); if (c === AC) soundLibs(); return c.__bus; }
/* the song: four tracks of sixteen steps, each step empty or a degree of the scale */
var PITCH = { bird: 6, parrot: 8, owl: 3, raptor: 5, waterbird: 4, flyingfox: 5, bat: 9, possum: 2, macropod: 0, frog: 3, lizard: 1, snake: 0, turtle: 1, bee: 9, butterfly: 8, moth: 7, spider: 6, snail: 1, plant: 0 };
var deg = function (g) { return PITCH[g] != null ? PITCH[g] : 5; };
var gOf = function (n) { return n.g || (DB && n.sp ? (DB.field.filter(function (f) { return f.id === n.sp; })[0] || {}).g : '') || 'bird'; };
var blank = function (n) { var a = []; for (var i = 0; i < (n || 16); i++) a.push(null); return a; };
/* a song is one bar of sixteen steps, or four bars: a full sweep of the radar, so a whole turn of the web can be recorded */
var LEN = function (song) { return ((song || SONG).tracks[0].steps || []).length || 16; };
function setLen(n) { if (LEN() === n) return; SONG.tracks.forEach(function (tr) { var o = tr.steps, a = blank(n); for (var i = 0; i < n; i++) a[i] = o[i % o.length] || null; tr.steps = a; }); SEQ.page = 0; saveSong(); }
function newSong() { return { bpm: 80, scale: 'pelog', tracks: INS_K.slice(0, 4).map(function (k, i) { return { ins: k, vol: 1, oct: 0, len: i === 2 ? 1 : 0, mute: false, steps: blank() }; }) }; }
/* every note is a cell on the map: its pitch from its kind, its id and name kept, so nothing sounds that is not there */
var tied = function (song) { (song.tracks || []).forEach(function (tr) { tr.steps = (tr.steps || blank()).map(function (x) { return x && typeof x === 'object' && x.id ? x : null; }); }); return song; };
var SONG = tied(store.get('da.base.song', null) || newSong());
var SONGS = store.get('da.base.songs', []).map(function (s) { s.song = tied(s.song); return s; });
var saveSong = function () { store.set('da.base.song', SONG); remember(); };
/* the deck's songs in the one library: the SOUND desk's four tracks of 32 steps (da.aura.songs), every step here every other step there */
function toLib(sg, at) { if (!sg || !sg.tracks) return; var rows = [0, 1, 2, 3].map(function (i) { var r = [], tr = sg.tracks[i] || { steps: [] }; for (var k = 0; k < 32; k++) r.push('.');
    (tr.steps || []).forEach(function (x, st) { if (x && st < 16) r[st * 2] = String(Math.abs(Math.round(+x.d || 0)) % (i === 3 ? 5 : 10)); }); return r.join(''); });
  var code = 'v1' + (sg.scale === 'slendro' ? 1 : 0) + '1' + rows.join('-'); if (!/\d/.test(rows.join(''))) return;
  var kept = store.get('da.aura.songs', []) || []; if (kept.some(function (q) { return q.code === code; })) return;
  var nm = ''; sg.tracks.some(function (tr) { return (tr.steps || []).some(function (x) { return x && x.t ? (nm = x.t) : false; }); });
  kept.unshift({ code: code, at: at || Date.now(), name: nm || 'SONG' }); kept.splice(24); store.set('da.aura.songs', kept); }
if (SONGS.length && !store.get('da.base.joined', false)) { SONGS.slice().reverse().forEach(function (s) { toLib(s.song, s.at); }); store.set('da.base.joined', true); }
/* undo: the deck and the sets as they were before each change, the last fifty kept; ↶ steps back one */
var UNDO = [], lastState = null;
var stateNow = function () { return JSON.stringify({ song: SONG, sets: WEB.sets, path: pathOn() }); };
function remember() { var st = stateNow(); if (lastState && st !== lastState) { UNDO.push(lastState); if (UNDO.length > 50) UNDO.shift(); } lastState = st; var b = $('#d-undo'); if (b) b.disabled = !UNDO.length; }
function undo() { if (!UNDO.length) return; var st = JSON.parse(UNDO.pop()); SONG = tied(st.song); WEB.sets = st.sets || []; WEB.path = st.path !== false; lastState = stateNow(); store.set('da.base.song', SONG); store.set('da.base.web', WEB); paintDeck(); if (radioPaint) radioPaint(); render(); droneSync(); }
lastState = stateNow();
/* ───────── the web's voice: not beats, a breath. Each life opened holds a low tone at its kind's place in the scale, louder the more
   of it was opened (a jellyfish sings fullest); each set added lays its own tone under them; the filter opens as the trail grows and
   the slow swell of each tone follows how far apart its cells are. A new stick is heard as a glide from the cell before to the cell
   now. Nothing sounds that is not a cell on the map; it fades when RADIO and the map are closed, and ∿ turns it off ───────── */
var DRONE = { on: store.get('da.base.drone', true) !== false, v: {}, lp: null, out: null };
var hz = function (d, oct) { return 110 * Math.pow(2, ((oct || 0) * 12 + Math.floor(d / 5) * 12 + SCALES[SONG.scale][d % 5]) / 12); };
function droneVoices() {
  var by = {}; if (pathOn()) Object.keys(WEB.nodes).forEach(function (id) { var n = WEB.nodes[id]; if (!n.cn) return; var b = by[n.cn] = by[n.cn] || { k: 'l:' + n.cn, g: n.g, ns: [] }; b.ns.push(n); });
  var V = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.ns.length - a.ns.length; }).slice(0, 4).map(function (b) {
    var far1 = 0; b.ns.forEach(function (a) { b.ns.forEach(function (c) { far1 = Math.max(far1, dist(a, c)); }); });
    return { k: b.k, f: hz(deg(b.g), -1), g: Math.min(0.05, 0.012 + 0.008 * b.ns.length), lfo: 0.04 + Math.min(0.2, far1 / 20000) };
  });
  webSets().slice(0, 3).forEach(function (s) { var g = (s.pts && s.pts[0] && s.pts[0].g) || 'bird'; V.push({ k: 's:' + s.k, f: hz(deg(g), -2), g: 0.03, lfo: 0.03 }); });
  return V;
}
function droneSync() {
  if (!AC) return; var c = AC, t = c.currentTime, body = document.body.classList;
  var wanted = DRONE.on && ((pathOn() && WEB.seq.length >= 2) || webSets().length) && (body.contains('mapmode') || ($('#deck') && !sheet.hidden));
  if (!DRONE.out) { DRONE.lp = c.createBiquadFilter(); DRONE.lp.type = 'lowpass'; DRONE.lp.Q.value = 0.7; DRONE.out = c.createGain(); DRONE.out.gain.value = 0; DRONE.lp.connect(DRONE.out); DRONE.out.connect(bus(c)); }
  DRONE.out.gain.setTargetAtTime(wanted ? 0.9 : 0, t, wanted ? 1.2 : 0.6);
  DRONE.lp.frequency.setTargetAtTime(Math.min(2600, 380 + 90 * webEdges().length), t, 1.5);
  var V = wanted ? droneVoices() : [], keep = {};
  V.forEach(function (v) {
    keep[v.k] = 1; var x = DRONE.v[v.k];
    if (!x) {
      x = DRONE.v[v.k] = { g: c.createGain(), o1: c.createOscillator(), o2: c.createOscillator(), l: c.createOscillator(), lg: c.createGain() };
      x.o1.type = 'sine'; x.o2.type = 'triangle'; x.o2.detune.value = 7; x.g.gain.value = 0;
      x.l.frequency.value = v.lfo; x.lg.gain.value = v.g * 0.5; x.l.connect(x.lg); x.lg.connect(x.g.gain);
      x.o1.connect(x.g); x.o2.connect(x.g); x.g.connect(DRONE.lp); x.o1.start(); x.o2.start(); x.l.start();
    }
    x.o1.frequency.setTargetAtTime(v.f, t, 0.8); x.o2.frequency.setTargetAtTime(v.f * 2, t, 0.8); x.l.frequency.setTargetAtTime(v.lfo, t, 2); x.lg.gain.setTargetAtTime(v.g * 0.5, t, 2); x.g.gain.setTargetAtTime(v.g, t, 1.4);
  });
  Object.keys(DRONE.v).forEach(function (k) { if (keep[k]) return; var x = DRONE.v[k]; x.g.gain.setTargetAtTime(0, t, 0.8); setTimeout(function () { try { x.o1.stop(); x.o2.stop(); x.l.stop(); } catch (e) { /* gone */ } }, 4000); delete DRONE.v[k]; });
}
/* a stick drawn: heard as a glide from where attention was to where it is now, long and soft, through the room */
function glide(a, b) {
  if (!AC || !DRONE.on) return; var c = AC, t = c.currentTime + 0.02, o = c.createOscillator(), g = c.createGain(), f0 = hz(deg(a.g || 'bird'), 0), f1 = hz(deg(b.g || 'bird'), 0);
  o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 1.1);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.25); g.gain.setTargetAtTime(0, t + 1.1, 0.7);
  o.connect(g); g.connect(bus(c)); o.start(t); o.stop(t + 4.5); window.__glides = (window.__glides || 0) + 1;
}

function noteAt(c, tr, d, t, out) { var I = INS[tr.ins]; var f = I.base ? I.base * Math.pow(2, (tr.oct * 12 + Math.floor(d / 5) * 12 + SCALES[SONG.scale][d % 5]) / 12) : d * 120; I.fn(c, out || bus(c), t, f, tr.len ? 1.7 : 0.75, [0.3, 0.55, 0.9][tr.vol]); }
function pluck(n) { var c = ac(); noteAt(c, SONG.tracks[SEQ.arm], deg(gOf(n)), c.currentTime + 0.01); }
var SEQ = { on: false, step: 0, cur: 0, next: 0, timer: 0, rec: false, arm: 0, open: -1 };
var stepDur = function (s) { return 60 / (s || SONG).bpm / 4; };
function seqStart() { var c = ac(); SEQ.on = true; SEQ.seen = 0; SEQ.look = 0.12; SEQ.step = 0; SEQ.next = c.currentTime + 0.06; SEQ.t0 = SEQ.next; clearInterval(SEQ.timer); SEQ.timer = setInterval(seqTick, 25); paintDeck(); }
function seqStop() { SEQ.on = false; clearInterval(SEQ.timer); paintDeck(); }
/* steps are set down an eighth of a second ahead; a phone held up for longer than that is given more room (up to half a second),
   and a step it missed altogether is let go, never played late in a burst */
function seqTick() {
  var c = AC, nw = performance.now(), gap = SEQ.seen ? (nw - SEQ.seen) / 1000 : 0; SEQ.seen = nw; SEQ.look = gap > 0.07 ? Math.min(0.5, Math.max(SEQ.look || 0.12, gap * 2 + 0.06)) : Math.max(0.12, (SEQ.look || 0.12) - 0.001);
  while (SEQ.next < c.currentTime - 0.02) { SEQ.next += stepDur(); SEQ.step = (SEQ.step + 1) % LEN(); }
  while (SEQ.next < c.currentTime + SEQ.look) {
    var s = SEQ.step, t = SEQ.next;
    SONG.tracks.forEach(function (tr) { var d = tr.steps[s]; if (d && !tr.mute) noteAt(c, tr, d.d, t); });
    setTimeout(function () { SEQ.cur = s; showStep(s); }, Math.max(0, (t - c.currentTime) * 1000));
    SEQ.next += stepDur(); SEQ.step = (SEQ.step + 1) % LEN();
  }
}
function showStep(s) {
  var pg = Math.floor(s / 16); if (pg !== (SEQ.page || 0) && (SEQ.rec || radar.on) && Date.now() - (SEQ.picked || 0) > 4000) { SEQ.page = pg; paintDeck(); return; }
  $$('#deck .cells').forEach(function (row) { var b = row.children; for (var i = 0; i < b.length; i++) b[i].classList.toggle('now', pg === (SEQ.page || 0) && i === s % 16); });
}
/* placing, like tape: armed and recording, a life lands on the step now sounding, as a note of its kind */
function placeNote(n, at) {
  if (!n || (!SEQ.rec && at == null)) return false; if (!SEQ.on) seqStart();
  var tr = SONG.tracks[SEQ.arm], st = at == null ? SEQ.cur : at; tr.steps[st] = { d: deg(gOf(n)), id: n.id, g: gOf(n), t: nameOf(n) }; saveSong(); noteAt(ac(), tr, tr.steps[st].d, AC.currentTime + 0.01); attend(n); paintDeck(); return true;
}
function lit(n) { $$('.tiles button.on').forEach(function (b) { b.classList.remove('on'); }); var t = document.getElementById('t-' + n.id); if (t) t.classList.add('on'); }
var deckEl = null, insTap = { i: -1, t: 0 };
function deck(el) { deckEl = el; paintDeck(); }
var songEmpty = function () { return !SONG.tracks.some(function (tr) { return tr.steps.some(function (x) { return !!x; }); }); };

function paintDeck() {
  if (!deckEl || !document.contains(deckEl)) return;
  var h = '<div class="tport"><button class="g rec' + (SEQ.rec ? ' on' : '') + '" id="d-rec" aria-label="Record" title="Record">●</button><button class="g" id="d-play" aria-label="Play" title="Play">' + (SEQ.on ? '■' : '▶') + '</button>' +
    '<button class="g' + (radar.on ? ' on' : '') + '" id="d-radar" aria-label="Radar" title="Radar">◎</button><button class="g" id="d-clear" aria-label="Clear the armed track" title="Clear the armed track">⌫</button>' +
    '<button class="g" id="d-wav" aria-label="Keep and download" title="Keep and download">⇩</button><button class="g" id="d-undo" aria-label="Undo" title="Undo"' + (UNDO.length ? '' : ' disabled') + '>↶</button><button class="g" id="d-cp" aria-label="The song into PRINT, to compose" title="The song into PRINT, to compose">→' + glyph('shop') + '</button><button class="g' + (DRONE.on ? ' on' : '') + '" id="d-drone" aria-label="The web\'s voice" title="The web\'s voice">∿</button></div>';
  h += '<div class="deck" id="deck">' + SONG.tracks.map(function (tr, i) {
    var row = '<div class="tr"><button class="ins' + (SEQ.arm === i ? ' arm' : '') + (tr.mute ? ' mute' : '') + '" data-t="' + i + '" aria-label="' + tr.ins + '" title="' + tr.ins + ' · double-tap for its settings">' + INS[tr.ins].g + '</button><div class="cells" data-t="' + i + '">' +
      tr.steps.slice((SEQ.page || 0) * 16, (SEQ.page || 0) * 16 + 16).map(function (d, s) { s += (SEQ.page || 0) * 16; return '<button data-s="' + s + '"' + (d ? ' class="n" style="--tone:' + (TONE[d.g] || '#A89A86') + '" title="' + esc(d.t) + '"' : '') + ' aria-label="step ' + (s + 1) + (d ? ': ' + esc(d.t) : '') + '"></button>'; }).join('') + '</div></div>';
    if (SEQ.open === i) row += '<div class="tr"><span></span><div class="set">' + INS_K.map(function (k) { return '<button data-ins="' + k + '" class="' + (tr.ins === k ? 'on' : '') + '" title="' + k + '">' + INS[k].g + '</button>'; }).join('') +
      '<span class="v">·</span>' + [0, 1, 2].map(function (v) { return '<button data-vol="' + v + '" class="' + (tr.vol === v ? 'on' : '') + '" title="volume">' + '▮▮▮'.slice(0, v + 1) + '</button>'; }).join('') +
      '<span class="v">·</span><button data-oct="-1" title="lower">−</button><span class="v">' + (tr.oct > 0 ? '+' : '') + tr.oct + '</span><button data-oct="1" title="higher">+</button>' +
      '<span class="v">·</span><button data-len class="' + (tr.len ? 'on' : '') + '" title="long or short">' + (tr.len ? '━' : '╸') + '</button><button data-mute class="' + (tr.mute ? 'on' : '') + '" title="mute">∅</button></div></div>';
    return row;
  }).join('') + '<div class="glob">' + (LEN() > 16 ? '<span class="bars">' + [0, 1, 2, 3].map(function (b) { return '<button data-pg="' + b + '" class="' + (b === (SEQ.page || 0) ? 'on' : '') + '" title="bar ' + (b + 1) + '">' + (b + 1) + '</button>'; }).join('') + '</span><span class="v">·</span>' : '') + '<button id="d-len" title="' + (LEN() > 16 ? 'one bar' : 'four bars: a full sweep') + '">' + (LEN() > 16 ? '▮▮▮▮' : '▮') + '</button><span class="v">·</span><button id="d-slow" title="slower">−</button><span class="v">' + SONG.bpm + '</span><button id="d-fast" title="faster">+</button><span class="v">·</span><button id="d-scale" title="' + SONG.scale + '">' + (SONG.scale === 'pelog' ? '5̇' : '5') + '</button></div></div>';
  h += SONGS.length ? '<ul class="songs">' + SONGS.map(function (s, i) { return '<li><button class="t" data-load="' + i + '">♪ ' + esc(when(s.at)) + '</button><button class="g" data-wav="' + i + '" title="Download as sound">⇩</button><button class="g" data-del="' + i + '" title="Remove">×</button></li>'; }).join('') + '</ul>' : '';
  deckEl.innerHTML = h;
  var q = function (s) { return deckEl.querySelector(s); };
  q('#d-rec').addEventListener('click', function () { SEQ.rec = !SEQ.rec; if (SEQ.rec && !SEQ.on) seqStart(); paintDeck(); });
  q('#d-play').addEventListener('click', function () { if (SEQ.on) seqStop(); else seqStart(); });
  q('#d-radar').addEventListener('click', function () { if (!radar.on) setLen(64); radarOn(!radar.on); paintDeck(); });
  sureTap(q('#d-clear'), function () { SONG.tracks[SEQ.arm].steps = blank(LEN()); saveSong(); paintDeck(); });
  q('#d-len').addEventListener('click', function () { setLen(LEN() > 16 ? 16 : 64); paintDeck(); });
  $$('[data-pg]', deckEl).forEach(function (b) { b.addEventListener('click', function () { SEQ.page = +b.dataset.pg; SEQ.picked = Date.now(); paintDeck(); }); });
  q('#d-undo').addEventListener('click', undo);
  q('#d-cp').addEventListener('click', function () { if (songEmpty()) return; compAdd({ k: 'song', song: JSON.parse(JSON.stringify(SONG)) }); location.hash = 'print'; });
  q('#d-drone').addEventListener('click', function () { DRONE.on = !DRONE.on; store.set('da.base.drone', DRONE.on); ac(); droneSync(); paintDeck(); });
  q('#d-wav').addEventListener('click', function () { if (!songEmpty()) { SONGS.unshift({ at: Date.now(), song: JSON.parse(JSON.stringify(SONG)) }); if (SONGS.length > 12) SONGS.pop(); store.set('da.base.songs', SONGS); toLib(SONG); } wavOf(SONG); paintDeck(); });
  q('#d-slow').addEventListener('click', function () { SONG.bpm = Math.max(60, SONG.bpm - 8); saveSong(); paintDeck(); });
  q('#d-fast').addEventListener('click', function () { SONG.bpm = Math.min(180, SONG.bpm + 8); saveSong(); paintDeck(); });
  q('#d-scale').addEventListener('click', function () { SONG.scale = SONG.scale === 'pelog' ? 'slendro' : 'pelog'; saveSong(); paintDeck(); });
  /* a track's key: a touch arms it; two touches open its settings */
  $$('.ins', deckEl).forEach(function (b) { b.addEventListener('click', function () { var i = +b.dataset.t, now = Date.now(); if (insTap.i === i && now - insTap.t < 400) { SEQ.open = SEQ.open === i ? -1 : i; insTap = { i: -1, t: 0 }; } else { SEQ.arm = i; insTap = { i: i, t: now }; } paintDeck(); }); });
  $$('.cells', deckEl).forEach(function (row) { var t = +row.dataset.t, tr = SONG.tracks[t]; $$('button', row).forEach(function (b) { b.addEventListener('click', function () { var st = +b.dataset.s; SEQ.picked = Date.now();
    if (tr.steps[st]) { tr.steps[st] = null; saveSong(); paintDeck(); return; }
    if (OPEN) { SEQ.arm = t; placeNote(OPEN, st); } else { b.classList.add('no'); setTimeout(function () { b.classList.remove('no'); }, 400); } }); }); });
  if (SEQ.open >= 0) { var tr = SONG.tracks[SEQ.open], set = deckEl.querySelector('.set');
    $$('[data-ins]', set).forEach(function (b) { b.addEventListener('click', function () { tr.ins = b.dataset.ins; saveSong(); var last = tr.steps.filter(Boolean).pop(); if (last) noteAt(ac(), tr, last.d, AC.currentTime + 0.01); paintDeck(); }); });
    $$('[data-vol]', set).forEach(function (b) { b.addEventListener('click', function () { tr.vol = +b.dataset.vol; saveSong(); paintDeck(); }); });
    $$('[data-oct]', set).forEach(function (b) { b.addEventListener('click', function () { tr.oct = Math.max(-2, Math.min(2, tr.oct + +b.dataset.oct)); saveSong(); paintDeck(); }); });
    set.querySelector('[data-len]').addEventListener('click', function () { tr.len = tr.len ? 0 : 1; saveSong(); paintDeck(); });
    set.querySelector('[data-mute]').addEventListener('click', function () { tr.mute = !tr.mute; saveSong(); paintDeck(); });
  }
  $$('[data-load]', deckEl).forEach(function (b) { b.addEventListener('click', function () { SONG = JSON.parse(JSON.stringify(SONGS[+b.dataset.load].song)); saveSong(); paintDeck(); if (!SEQ.on) seqStart(); }); });
  $$('[data-wav]', deckEl).forEach(function (b) { b.addEventListener('click', function () { wavOf(SONGS[+b.dataset.wav].song); }); });
  $$('[data-del]', deckEl).forEach(function (b) { sureTap(b, function () { var i = +b.dataset.del, gone = SONGS.splice(i, 1)[0]; store.set('da.base.songs', SONGS); paintDeck(); undoToast(function () { SONGS.splice(i, 0, gone); store.set('da.base.songs', SONGS); paintDeck(); }); }); });
  if (SEQ.on) showStep(SEQ.cur);
}
/* the sound file is a loop: whole turns of the song (about four bars), its notes from the first sample, the room's tail folded back
   onto the start, no fade at the end, so played on repeat it carries on without a seam */
function wavOf(song) { soundLibs().then(function () { wavNow(song); }); }
function wavNow(song) {
  var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return;
  var keep = SONG; SONG = song; var L = LEN(song), reps = Math.max(1, Math.round(64 / L)), sd = stepDur(song), loop = sd * L * reps, SR = 44100, N = Math.round(loop * SR), tail = 6, c = new OC(2, N + tail * SR, SR), out = bus(c);
  for (var r = 0; r < reps; r++) for (var st = 0; st < L; st++) song.tracks.forEach(function (tr) { var d = tr.steps[st]; if (d && !tr.mute) noteAt(c, tr, d.d, (r * L + st) * sd, out); });
  SONG = keep;
  var done = function (buf) {
    var chans = []; for (var ch = 0; ch < buf.numberOfChannels; ch++) { var d = buf.getChannelData(ch), o = new Float32Array(N); o.set(d.subarray(0, N)); for (var k = N; k < d.length; k++) o[k % N] += d[k]; chans.push(o); }
    var looped = { numberOfChannels: chans.length, length: N, sampleRate: SR, getChannelData: function (i) { return chans[i]; } };
    var blob = wav(looped), a = document.createElement('a'); a.download = 'novel-global-song-loop.wav'; a.href = URL.createObjectURL(blob); document.body.appendChild(a); a.click(); a.remove(); window.__lastWav = blob.size; window.__lastLoop = { samples: N, seconds: loop };
  };
  c.oncomplete = function (e) { if (!c.__done) { c.__done = 1; done(e.renderedBuffer); } };
  var p = c.startRendering(); if (p && p.then) p.then(function (buf) { if (!c.__done) { c.__done = 1; done(buf); } });
}
function wav(buf) {
  var ch = buf.numberOfChannels, n = buf.length, ab = new ArrayBuffer(44 + n * ch * 2), v = new DataView(ab), o = 44, chans = [];
  var str = function (p, s) { for (var i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  for (var i = 0; i < ch; i++) chans.push(buf.getChannelData(i));
  for (var k = 0; k < n; k++) for (var j = 0; j < ch; j++) { var x = Math.max(-1, Math.min(1, chans[j][k])); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7FFF, true); o += 2; }
  return new Blob([ab], { type: 'audio/wav' });
}
/* the radar: a toggle. A hand turns over the ground in view; each knot it passes sounds on the armed track, and, recording, is placed */
var radar = { on: false, a: 0, t: 0, raf: 0 };
var sweepEl = (function () { var s = svg('svg', { id: 'sweep', 'aria-hidden': 'true' }); s.appendChild(svg('circle', { 'class': 'rim' })); s.appendChild(svg('line', { 'class': 'hand' })); terrain.appendChild(s); return s; })();
function radarCentre() { var wide = innerWidth >= 760, sh = sheet.hidden ? 0 : sheet.getBoundingClientRect(); var w = wide && !sheet.hidden ? map.w - sh.width : map.w, h = !wide && !sheet.hidden ? sh.top : map.h; return [w / 2, h / 2 + (wide ? 0 : 20), Math.max(60, Math.min(w, h) / 2 - 24)]; }
function radarOn(on) {
  radar.on = on; cancelAnimationFrame(radar.raf); sweepEl.style.display = on ? 'block' : 'none';
  if (on) { ac(); radar.t = 0; var spin = function (now) { if (!radar.on) return; var dt = radar.t ? (now - radar.t) / 1000 : 0; radar.t = now; var a0 = radar.a; radar.a = SEQ.on && AC ? 2 * Math.PI * ((((AC.currentTime - SEQ.t0) / (LEN() * stepDur())) % 1) + 1) % (2 * Math.PI) : (radar.a + dt * Math.PI * 2 / 10) % (Math.PI * 2);
    var c = radarCentre(); var rim = sweepEl.querySelector('.rim'), hand = sweepEl.querySelector('.hand');
    rim.setAttribute('cx', c[0]); rim.setAttribute('cy', c[1]); rim.setAttribute('r', c[2]);
    hand.setAttribute('x1', c[0]); hand.setAttribute('y1', c[1]); hand.setAttribute('x2', c[0] + Math.cos(radar.a) * c[2]); hand.setAttribute('y2', c[1] + Math.sin(radar.a) * c[2]);
    hits.knots.forEach(function (k) {
      var dx = k.x - c[0], dy = k.y - c[1]; if (dx * dx + dy * dy > c[2] * c[2]) return;
      var an = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2); var hit = a0 <= radar.a ? an > a0 && an <= radar.a : an > a0 || an <= radar.a;
      if (hit && dt) { if (!placeNote(k.n)) pluck(k.n); lit(k.n); }
    });
    radar.raf = requestAnimationFrame(spin); }; radar.raf = requestAnimationFrame(spin); }
}
/* ───────── a peek: what a knot, a tile or a thread is, in a small card over where one is. Nothing navigates away; × or a touch
   elsewhere puts it back ───────── */
var peekEl = (function () { var d = document.createElement('div'); d.id = 'peek'; d.hidden = true; document.body.appendChild(d); return d; })();
var OPEN = null;
function peek(n) {
  if (!n) { peekEl.hidden = true; OPEN = null; return; }
  if (peekEl.hidden && !(history.state && history.state.peek)) history.pushState({ peek: 1 }, '');
  OPEN = n; attend(n); net.focus = n; net.links = n.seen || []; drawNet();
  var pic = PHOTOS[n.id] || n.thumb || n.photoURL || n.icon || '';
  var f = DB && DB.field.filter(function (x) { return x.id === n.sp || (n.sci && x.n === n.sci) || (n.cn && lower(x.cn) === lower(n.cn)); })[0];
  var r = read({ id: n.id, say: n.say || '', tags: n.tags || [], spId: f ? f.id : n.sp, lat: n.lat, lng: n.lng, wx: n.wx });
  var lines = n.wishText || null;
  var here = NOTES[0] && NOTES[0].mine !== false ? NOTES[0] : map;
  peekEl.innerHTML = (pic ? '<div class="pk-ph" style="background-image:url(\'' + esc(pic) + '\')"></div>' : '') + '<div class="pk">' +
    '<div class="pk-t">' + (f ? '<button class="nm" id="pk-g" aria-expanded="false" title="What the guide says">' + esc(nameOf(n)) + ' <i>▸</i></button>' : '<b>' + esc(nameOf(n)) + '</b>') + (n.sci ? '<i>' + esc(n.sci) + '</i>' : '') + '<small><span class="dot" style="background:' + toneOf(n) + '"></span>' + (n.at ? ago(n.at) : '') + (isFinite(n.lat) && here && isFinite(here.lat) ? ' · ' + far(Math.round(dist(n, here))) : '') + (n.sent ? ' ' + pips(n.sent.s) : '') + (n.credit ? ' · ' + esc(n.credit) : '') + '</small>' +
    (r.issue || r.hot ? '<p class="pk-a">' + esc(r.lines[0].t) + '</p>' : f && !n.say ? '<p>' + esc(f.aware || f.help || '') + '</p>' : n.say && n.cn ? '<p>' + esc(n.say) + '</p>' : '') +
    (lines ? '<div class="pk-w">' + lines.filter(Boolean).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>' : '') +
    (r.call && (r.issue || r.hot) && !(lines && lines.join(' ').indexOf(r.call.n) >= 0) ? '<a class="call" href="' + esc(r.call.tel) + '"><b>' + esc(r.call.label) + '</b><span>' + esc(r.call.n) + '</span></a>' : '') + (f ? '<div class="pk-more" id="pk-more" hidden></div>' : '') + '</div>' +
    '<div class="pk-k"><button class="g" id="pk-snd" title="Hear it">♪</button><button class="g" id="pk-add" title="Into the armed track">＋</button><button class="g" id="pk-x" title="Close">×</button></div></div>';
  peekEl.hidden = false;
  $('#pk-x').addEventListener('click', function () { if (history.state && history.state.peek) history.back(); else peek(null); });
  $('#pk-snd').addEventListener('click', function () { pluck(n); });
  /* this cell, into the track armed: at the step sounding, or the first one free */
  $('#pk-add').addEventListener('click', function () { var tr = SONG.tracks[SEQ.arm], st = SEQ.on ? SEQ.cur : Math.max(0, tr.steps.indexOf(null, (SEQ.page || 0) * 16)); placeNote(n, st); var b = $('#pk-add'); if (b) { b.classList.add('on'); setTimeout(function () { b.classList.remove('on'); }, 500); } });
  /* what the guide says, unfolded here in the card: nothing leaves where one is */
  var gb = $('#pk-g'); if (gb) gb.addEventListener('click', function () {
    var mo = $('#pk-more'), open1 = mo.hidden; mo.hidden = !open1; gb.setAttribute('aria-expanded', String(open1)); $('i', gb).textContent = open1 ? '▾' : '▸';
    if (open1 && !mo.innerHTML) mo.innerHTML = '<dl class="spec"><dt>Status</dt><dd>' + esc(STATUS_OF[f.st] || f.st || '—') + '</dd><dt>Where</dt><dd>' + esc(f.where || '—') + '</dd>' + (f.event ? '<dt>Watch for</dt><dd>' + esc(f.event) + '</dd>' : '') + (f.heat ? '<dt>Heat</dt><dd>' + '■■■'.slice(0, f.heat) + '□□□'.slice(f.heat) + '</dd>' : '') + '</dl>' + monthsTable(f) +
      '<ul class="plain">' + [f.aware, f.harm, f.help].filter(Boolean).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
  });
}
/* packs: the terrain and the field data switched on or off; one's own noticings out as a file to share, and others' in */
/* ───────── W.I.S.H.: a news page of strategies. Each poster made is a thread, ranked as Hacker News ranks (points over time, with
   gravity), the urgent lifted; the first is the hero, its art large. Open one: its poster, what is urgent about it, the W.I.S.H.es
   written in reply, and four lines to write one more, each with a minimised list of lines that fit this poster. What was sent shows
   here at once, whether or not a printer is on ───────── */
var VOTES = store.get('da.base.votes', {}), REPLIES = store.get('da.base.replies', {});
function repliesOf(n) { var own = (REPLIES[n.code] || []).slice(); if (n.wishText && n.wishText.some(Boolean)) own.unshift({ id: n.id + '-w', at: n.at, lines: n.wishText, mine: true, sent: n.sent, first: true }); return own.concat(WISHES.filter(function (w) { return w.re === n.code; })); }
function threads() {
  return NOTES.filter(function (n) { return n.mine !== false && !n.booth && (n.say || n.cn || n.thumb); }).concat(SHARED.filter(function (s) { return !s.booth && (s.say || s.cn); })).map(function (n) {
    var reps = repliesOf(n), h = (Date.now() - n.at) / 36e5, up = 1 + (VOTES[n.id] ? 1 : 0) + reps.length;
    return { n: n, reps: reps, up: up, score: (up * (n.issue ? 2 : 1)) / Math.pow(h + 2, 1.5) };
  }).sort(function (a, b) { return b.score - a.score; });
}
/* a thread as a small tree: what it is, and everything it touches, each branch one line; the data behind each (dates, distances,
   sources) kept back until pointed at or touched */
function treeHTML(n, r, t) {
  var dp = function (x) { return x ? ' <span class="dp">' + esc(x) + '</span>' : ''; };
  var f = DB && DB.field.filter(function (x) { return x.id === n.sp || (n.cn && lower(x.cn) === lower(n.cn)); })[0];
  var rows = [];
  if (f) rows.push(['life', esc(f.cn), [STATUS_OF[f.st] || f.st, f.where, f.event].filter(Boolean).join(' · ')]);
  (n.seen || []).slice(0, 3).forEach(function (o) { rows.push(['near', esc(o.cn || '·'), [o.d ? far(o.d) : '', o.at ? when(o.at).slice(0, 6) : ''].filter(Boolean).join(' · ')]); });
  var notes = []; SONG.tracks.forEach(function (tr) { tr.steps.forEach(function (d, s) { if (d && (d.id === n.id || (n.cn && d.t === n.cn))) notes.push(INS[tr.ins].g + ' ' + (s + 1)); }); });
  if (notes.length) rows.push(['song', notes.length + ' ♪', notes.slice(0, 6).join(' · ') + ' · ' + SONG.bpm + ' ' + SONG.scale]);
  var at = WEB.seq.indexOf(n.id); if (at >= 0) { var nb = [WEB.nodes[WEB.seq[at - 1]], WEB.nodes[WEB.seq[at + 1]]].filter(Boolean).map(nameOf); rows.push(['web', nb.length ? esc(nb.join(' — ')) : '◌', 'opened ' + (at + 1) + ' of ' + WEB.seq.length]); }
  (r.rel || []).filter(function (o) { return o.brief; }).slice(0, 2).concat(r.case ? [{ brief: r.case }] : []).forEach(function (o) { var b = o.brief; rows.push(['research', esc(b.t), [b.city, b.yr, b.fact].filter(Boolean).join(' · ') + (b.url ? ' · ' + ((b.url.match(/^https?:\/\/(?:www\.)?([^/]+)/) || [])[1] || '') : '')]); });
  if (t.reps.length) rows.push(['replies', t.reps.length + ' ✎', t.reps.map(function (w) { return ago(w.at); }).slice(0, 4).join(' · ')]);
  return '<ul class="tree"><li class="root"><b>◉ ' + esc(n.say || n.cn || '·') + '</b>' + dp(when(n.at) + ((n.data || [])[0] ? ' · ' + cap(n.data[0]) : '')) + '</li>' +
    rows.map(function (rw, i) { return '<li tabindex="0"><i>' + (i === rows.length - 1 ? '└─' : '├─') + ' ' + rw[0] + '</i> ' + rw[1] + dp(rw[2]) + '</li>'; }).join('') + '</ul>';
}
/* a W.I.S.H. begun without a noticing: a life if there is one, the place where the map is (or where one is), an icon for its picture,
   and its four lines, each with the lines that fit */
function newWishHTML(st) {
  var sp = st.sp && DB ? DB.field.filter(function (x) { return x.id === st.sp; })[0] : null, pseudo = { id: 'new', at: Date.now(), cn: sp ? sp.cn : '', sp: sp ? sp.id : '', lat: (ME || map).lat, lng: (ME || map).lng, data: [] };
  var r = read({ id: 'new', say: st.L[0] || '', tags: [], spId: pseudo.sp, lat: pseudo.lat, lng: pseudo.lng }), opts = wishOptions(pseudo, r);
  return '<div class="lbl">A NEW W.I.S.H.</div><div class="say-row"><span class="pr">◠</span><input id="nw-life" class="say" list="nw-lives" aria-label="A life (or none)" value="' + esc(sp ? sp.cn : '') + '"><datalist id="nw-lives">' + (DB ? DB.field.map(function (x) { return '<option value="' + esc(x.cn) + '">'; }).join('') : '') + '</datalist></div>' +
    (ICONS.length ? '<div class="lbl">ITS PICTURE</div>' + iconsRow(st.icon, 'nw-ico') : '') +
    '<div class="lbl">ITS FOUR LINES</div><div class="compose" id="nw-lines">' + [0, 1, 2, 3].map(function (i) { return '<div class="ln"><textarea rows="2" data-l="' + i + '">' + esc(st.L[i] || '') + '</textarea><select data-o="' + i + '" title="Lines that fit"><option value="">▾</option>' + opts[i].map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select></div>'; }).join('') + '</div>' +
    '<div class="row"><button class="g rm" id="nw-x" title="Leave it">×</button><span class="sp"></span><button class="go" id="nw-ok" title="Make it" style="margin:0">✓</button></div>';
}
function wishSheet(sel) {
  dockOn('wish'); BACKTO = null; PAGE = function () { wishSheet(sel); }; PAGEHASH = 'wish';
  var T = threads(), wide = innerWidth >= 760, chosen = sel ? T.filter(function (t) { return t.n.id === sel.id || t.n.code === sel.code; })[0] || { n: sel, reps: repliesOf(sel), up: 1 } : null;
  if (!chosen && wide && T.length) chosen = T[0];
  var making = null, editing = false;
  var wq = '', found = function () { return !wq ? T : T.filter(function (t) { var n = t.n; return lower([n.say, n.cn, n.sci, (n.tags || []).join(' '), (n.data || []).join(' '), (n.wishText || []).join(' '), t.reps.map(function (w) { return (w.lines || []).join(' '); }).join(' ')].join(' ')).indexOf(wq) >= 0; }); };
  var listHTML = function () {
    var T = found(); if (!T.length && wq) return '<p class="empty">—</p>';
    if (!T.length) return '<label class="eye solo" aria-label="Photograph" title="What have you noticed?"><svg viewBox="0 0 160 120" aria-hidden="true"><path class="stick" d="M16 54Q80 4 144 54"/><path class="stick" d="M16 54Q80 104 144 54"/><circle class="iris" cx="80" cy="54" r="19"/><g class="pupil"><ellipse cx="80" cy="54" rx="8" ry="6"/></g></svg><input class="shot" type="file" accept="image/*" capture="environment"></label>';
    var top = T[0], pic = PHOTOS[top.n.id] || top.n.thumb || top.n.photoURL || '';
    return '<button class="hero" data-th="' + esc(top.n.id) + '"><span class="art' + (pic ? '' : ' none') + '"' + (pic ? ' style="background-image:url(\'' + esc(pic) + '\')"' : '') + '></span><h3>' + esc(top.n.say || top.n.cn) + '</h3><span class="meta">' + metaOf(top) + '</span></button>' +
      '<ol class="hn">' + T.map(function (t) { var p = PHOTOS[t.n.id] || t.n.thumb || t.n.photoURL || ''; return '<li><button class="up' + (VOTES[t.n.id] ? ' on' : '') + '" data-up="' + esc(t.n.id) + '" title="Up">▲</button><span class="th"' + (p ? ' style="background-image:url(\'' + esc(p) + '\')"' : '') + '></span><button class="t" data-th="' + esc(t.n.id) + '"><b>' + (t.n.issue ? '<i class="u"></i>' : '') + esc(t.n.say || t.n.cn) + '</b><span class="meta">' + metaOf(t) + '</span></button></li>'; }).join('') + '</ol>';
  };
  var threadHTML = function (t) {
    var n = t.n, r = read({ id: n.id, say: n.say || '', tags: n.tags || [], spId: n.sp, lat: n.lat, lng: n.lng, wx: n.wx }), opts = wishOptions(n, r), draft = wishLines(n, r).map(function (l) { return l[1]; });
    var pic = PHOTOS[n.id] || n.thumb || n.photoURL || '';
    return (wide ? '' : '<button class="g back" id="w-back" title="Back">←</button>') +
      (pic ? '<div class="hero"><span class="art" style="background-image:url(\'' + esc(pic) + '\')"></span></div>' : '') +
      '<h2>' + esc(n.say || n.cn) + (n.mine !== false && NOTES.indexOf(n) >= 0 ? ' <button class="g ed" id="w-edit" aria-label="Change its lines" title="Change its lines">✎</button>' : '') + '</h2><p class="meta">' + metaOf(t) + '</p>' +
      (editing ? '<div class="compose" id="w-ed">' + [0, 1, 2, 3].map(function (i) { return '<div class="ln"><textarea rows="2" data-l="' + i + '">' + esc(((n.wishText || draft)[i]) || '') + '</textarea><select data-o="' + i + '" title="Lines that fit"><option value="">▾</option>' + opts[i].map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select></div>'; }).join('') + '<div class="row"><span class="sp"></span><button class="go" id="w-save" title="Keep these lines" style="margin:0">✓</button></div></div>' : '') +
      alertHTML(r) + '<div class="lbl">WHAT IT TOUCHES</div>' + treeHTML(n, r, t) + (t.reps.length ? '<div class="lbl">REPLIES</div>' : '') +
      t.reps.map(function (w) { return '<div class="reply">' + (w.mine && !w.first && REPLIES[n.code] ? '<button class="rm" data-rr="' + esc(w.id) + '" aria-label="Delete" title="Delete">×</button>' : '') + (w.lines || []).filter(Boolean).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '<p class="meta">' + (w.mine ? '● ' : '○ ') + ago(w.at) + (w.sent ? ' ' + pips(w.sent.s) : '') + '</p></div>'; }).join('') +
      '<div class="lbl">ANSWER</div><div class="compose" id="w-new">' + 'WISH'.split('').map(function (k, i) { return '<div class="ln"><i>' + k + '</i><textarea rows="2" data-l="' + i + '">' + esc(t.reps.length ? '' : draft[i] || '') + '</textarea><select data-o="' + i + '" title="Lines that fit"><option value="">▾</option>' + opts[i].map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select></div>'; }).join('') +
      '<div class="ctl" style="margin-top:10px"><button class="g" id="w-print" title="Print it">' + glyph('print') + '</button><button class="go" id="w-post" title="Add it to the thread" style="margin:0">→</button></div></div>';
  };
  /* the map beside the threads (on a wide screen): the posters found, the one open with its constellation; one touched there opens here */
  var placed = false, onMap = function (refit) {
    net.wish = innerWidth >= 760; document.body.classList.toggle('wishmap', net.wish); net.wishList = found(); net.focus = chosen ? chosen.n : null; net.links = []; net.onWish = function (t) { chosen = t; paint(); };
    var l = net.wishList.map(function (t) { return t.n; }).filter(function (n) { return isFinite(n.lat); });
    if (net.wish && l.length && (!placed || refit)) { placed = true; fitBeside(l, innerWidth - Math.min(1040, innerWidth)); } else render();
  };
  var paint = function () {
    /* what was being written stays written when the thread is drawn again (others' replies arriving) */
    var was = $$('#w-new textarea').map(function (x) { return x.value; }), wasId = chosen && chosen.n.id;
    T = threads(); if (chosen) chosen = T.filter(function (t) { return t.n.id === chosen.n.id; })[0] || chosen;
    var main = !wide && (chosen || making) ? '' : '<div>' + '<div class="say-row wq"><span class="pr">⌕</span><input id="w-q" class="say" type="search" aria-label="Search the threads" value="' + esc(wq) + '"><button class="g" id="w-make" aria-label="A new W.I.S.H., without a noticing" title="A new W.I.S.H., without a noticing">+</button></div>' + '<div id="w-list">' + listHTML() + '</div></div>', side = making ? '<div>' + newWishHTML(making) + '</div>' : chosen ? '<div>' + threadHTML(chosen) + '</div>' : '';
    open(head('wish') + '<div class="wish-grid">' + main + side + '</div>', false, 'wide');
    if (was.length && chosen && chosen.n.id === wasId) $$('#w-new textarea').forEach(function (x, i) { if (was[i] != null) x.value = was[i]; });
    var wireList = function () {
      $$('#w-list [data-th], .wish-grid > div:last-child [data-th]').forEach(function (b) { if (b.__w) return; b.__w = 1; b.addEventListener('click', function () { chosen = T.filter(function (t) { return t.n.id === b.dataset.th; })[0]; was = []; paint(); }); });
    };
    wireList(); onMap();
    /* a new W.I.S.H.: a life, a picture, four lines; ✓ makes it a thread of its own */
    var mk = $('#w-make'); if (mk) mk.addEventListener('click', function () { making = { sp: '', L: ['', '', '', ''], icon: null }; chosen = null; paint(); });
    if (making) {
      var li = $('#nw-life'); li.addEventListener('change', function () { var v = lower(li.value.trim()), f = DB && DB.field.filter(function (x) { return lower(x.cn) === v; })[0]; making.sp = f ? f.id : ''; paint(); });
      $$('#nw-ico [data-ic]').forEach(function (b) { b.addEventListener('click', function () { var ic = iconOf(b.dataset.ic); making.icon = making.icon === ic.src ? null : ic.src; paint(); }); });
      $$('#nw-lines textarea').forEach(function (x) { x.addEventListener('input', function () { making.L[+x.dataset.l] = x.value; }); });
      $$('#nw-lines select').forEach(function (sl) { sl.addEventListener('change', function () { if (!sl.value) return; making.L[+sl.dataset.o] = sl.value; paint(); }); });
      $('#nw-x').addEventListener('click', function () { making = null; paint(); });
      $('#nw-ok').addEventListener('click', function () {
        var L = making.L.map(function (x) { return String(x || '').trim(); }); if (!L.some(Boolean)) return;
        var f = making.sp && DB ? DB.field.filter(function (x) { return x.id === making.sp; })[0] : null, here = ME || map, id = 'w' + Date.now().toString(36);
        var n = { id: id, at: Date.now(), mine: true, wish: true, lat: +(+here.lat).toFixed(5), lng: +(+here.lng).toFixed(5), say: L[0] || (f ? f.cn : ''), cn: f ? f.cn : '', sci: f ? f.n : '', sp: f ? f.id : '', g: f ? f.g : '', tags: [], wishText: L, icon: making.icon || '', data: [] };
        n.code = code(id); NOTES.unshift(n); saveNotes(); attend(n); making = null; T = threads(); chosen = T.filter(function (x) { return x.n.id === id; })[0] || { n: n, reps: [], up: 1 }; paint();
      });
    }
    var we = $('#w-edit'); if (we) we.addEventListener('click', function () { editing = !editing; paint(); });
    if (editing) { $$('#w-ed select').forEach(function (sl) { sl.addEventListener('change', function () { if (!sl.value) return; $('#w-ed [data-l="' + sl.dataset.o + '"]').value = sl.value; sl.value = ''; }); });
      $('#w-save').addEventListener('click', function () { var n = chosen.n; n.wishText = $$('#w-ed textarea').map(function (x) { return x.value.trim(); }); saveNotes(); editing = false; paint(); }); }
    $$('.tree li').forEach(function (li2) { li2.addEventListener('click', function () { li2.classList.toggle('open'); }); });
    var qi = $('#w-q'); if (qi) qi.addEventListener('input', function () { wq = lower(qi.value.trim()); $('#w-list').innerHTML = listHTML(); wireList(); wireUp(); onMap(true); });
    var wireUp = function () { $$('[data-up]').forEach(function (b) { if (b.__u) return; b.__u = 1; b.addEventListener('click', function () { var id = b.dataset.up; if (VOTES[id]) delete VOTES[id]; else VOTES[id] = 1; store.set('da.base.votes', VOTES); paint(); }); }); };
    wireUp();
    var bk = $('#w-back'); if (bk) bk.addEventListener('click', function () { chosen = null; paint(); });
    $$('[data-rr]').forEach(function (b) { sureTap(b, function () { var l = REPLIES[chosen.n.code] || [], at = -1; l.forEach(function (w, i) { if (w.id === b.dataset.rr) at = i; }); if (at < 0) return; var gone = l.splice(at, 1)[0]; store.set('da.base.replies', REPLIES); paint(); undoToast(function () { l.splice(at, 0, gone); store.set('da.base.replies', REPLIES); paint(); }); }); });
    var sh = $('#sheet .shot'); if (sh) sh.addEventListener('change', function () { onShot(sh.files[0]); });
    $$('#w-new select').forEach(function (s) { s.addEventListener('change', function () { if (!s.value) return; $('#w-new [data-l="' + s.dataset.o + '"]').value = s.value; s.value = ''; }); });
    var lines = function () { return $$('#w-new textarea').map(function (x) { return x.value.trim(); }); };
    var pr = $('#w-print'); if (pr) pr.addEventListener('click', function () { var n = chosen.n, L = lines(); if (!L.some(Boolean)) return; if (NOTES.indexOf(n) < 0) { n = Object.assign({}, n, { id: 'w' + Date.now().toString(36), mine: true, at: Date.now() }); n.code = code(n.id); NOTES.unshift(n); } n.wishText = L; n.wish = true; saveNotes(); var th = chosen.n; BACKTO = function () { wishSheet(th); }; stepS(n); });
    var po = $('#w-post'); if (po) po.addEventListener('click', function () {
      var n = chosen.n, L = lines(); if (!L.some(Boolean)) return;
      var w = { id: 'r' + Date.now().toString(36), at: Date.now(), lines: L, mine: true, sent: { s: 'sending' } }; (REPLIES[n.code] = REPLIES[n.code] || []).push(w); store.set('da.base.replies', REPLIES); paint();
      var body = { type: 'wish', re: n.code, lines: L, lat: +(+n.lat || map.lat).toFixed(3), lng: +(+n.lng || map.lng).toFixed(3) };
      send({ kind: 'record', code: code(w.id), body: JSON.stringify(body), lat: body.lat, lng: body.lng, dest: '' }).then(function (j) { w.sent = { id: j.id, s: j.status }; store.set('da.base.replies', REPLIES); paint(); })
        .catch(function (e) { w.sent = { s: e.status ? 'failed' : 'outbox' }; store.set('da.base.replies', REPLIES); paint(); });
    });
  };
  paint();
  db().then(loadShared).then(function () { if (!sheet.hidden && $('.wish-grid')) paint(); });
}
function metaOf(t) { var n = t.n; return '▲ ' + t.up + ' · ' + ((n.data || [])[0] ? esc(cap(n.data[0])) + ' · ' : '') + ago(n.at) + ' · ' + t.reps.length + ' ✎' + (n.sent ? ' ' + pips(n.sent.s) : ''); }

/* ───────── SHOP: one's posters and where each is, as three dots; the printers, listening or not; building one; making; packs ───────── */
function shopSheet() {
  dockOn('print'); BACKTO = null; PAGE = shopSheet; PAGEHASH = 'print';
  var mine = NOTES.filter(function (n) { return n.mine !== false; });
  open(head('shop') +
    '<label class="eye solo" aria-label="Photograph" title="What have you noticed?"><svg viewBox="0 0 160 120" aria-hidden="true"><path class="stick" d="M16 54Q80 4 144 54"/><path class="stick" d="M16 54Q80 104 144 54"/><circle class="iris" cx="80" cy="54" r="19"/><g class="pupil"><ellipse cx="80" cy="54" rx="8" ry="6"/></g><g class="threads"><path d="M56 76v18"/><path d="M72 79v26"/><path d="M88 79v26"/><path d="M104 76v18"/></g></svg><input class="shot" type="file" accept="image/*" capture="environment"></label>' +
    '<div class="lbl">COMPOSE · 80 MM</div><div id="comp"></div>' +
    '<div class="lbl">POSTERS</div><ul class="list" id="s-rec">' + (mine.length ? mine.slice(0, 30).map(function (n, i) { return '<li><button data-i="' + i + '"><span>' + esc(n.cn || n.say || n.code) + '</span><small id="s-st-' + i + '">' + (n.sent ? pips(n.sent.s) : '○○○') + '</small></button><button class="rm" data-rm="' + i + '" aria-label="Delete" title="Delete">×</button></li>'; }).join('') : '<li class="empty">· · ·</li>') + '</ul>' +
    '<div class="lbl">PRINTER</div><ul class="list" id="s-prn"><li class="empty">· · ·</li></ul>' +
    '<div class="lbl">MAKE · DOWNLOAD</div>' +
    '<div class="row" style="margin-top:10px"><a class="g" href="build-a-solar-printer.txt" target="_blank" rel="noopener" aria-label="Build a solar thermal printer" title="Build a solar thermal printer">' + glyph('sun') + '</a><button class="g" id="s-qr" aria-label="QR sticker for the photo booth" title="QR sticker for the photo booth">' + glyph('qr') + '</button><button class="g" id="s-poster" aria-label="Print the PRINT FREE poster" title="Print the PRINT FREE poster">' + glyph('print') + '</button><span id="s-pst"></span><a class="g" href="#pixel" aria-label="Pixel board" title="Pixel board">' + glyph('pixel') + '</a>' + (mine[0] ? '<button class="g" id="s-sign" aria-label="Sign" title="Sign">' + glyph('sign') + '</button>' : '') + '</div>' +
    '<div class="lbl">ICONS</div><div class="row icons-row">' + iconsRow(ICON_NEXT && iconOf(ICON_NEXT) ? iconOf(ICON_NEXT).src : null, 's-ico') +
      '<label class="g" aria-label="Add icons: pictures, GIFs or a pack" title="Add icons: pictures, GIFs or a pack">+<input id="s-ico-in" type="file" accept="image/*,.json,application/json" multiple hidden></label>' +
      (ICONS.length ? '<button class="g" id="s-ico-out" aria-label="Save the icons as a pack" title="Save the icons as a pack">⇩</button>' : '') + (ICON_NEXT ? '<button class="g rm" id="s-ico-x" aria-label="Delete this icon" title="Delete this icon">×</button>' : '') + '</div>' +
    '<div class="lbl">PACKS · CLASS</div>' + packsHTML() +
    '<div class="lbl">THIS DEVICE</div><div class="row wipe"><button class="g" id="s-wipe" aria-label="Wipe this device: every noticing, song, path and reply" title="Wipe this device: every noticing, song, path and reply">' + glyph('wipe') + '</button></div>');
  wirePacks(); composer($('#comp'));
  $$('#s-ico [data-ic]').forEach(function (b) { b.addEventListener('click', function () { ICON_NEXT = ICON_NEXT === b.dataset.ic ? null : b.dataset.ic; shopSheet(); }); });
  $('#s-ico-in').addEventListener('change', function () { iconFiles(this.files, function (got) { toast('◫ +' + got); shopSheet(); }); });
  var io = $('#s-ico-out'); if (io) io.addEventListener('click', function () { var a = document.createElement('a'); a.download = 'novel-global-icons.json'; a.href = URL.createObjectURL(new Blob([JSON.stringify({ pack: 'novel.global/icons', name: 'novel.global icons', icons: ICONS.map(function (i) { return { src: i.src, t: i.t }; }) })], { type: 'application/json' })); document.body.appendChild(a); a.click(); a.remove(); });
  var ix = $('#s-ico-x'); if (ix) sureTap(ix, function () { var at = -1; ICONS.forEach(function (i, k) { if (i.id === ICON_NEXT) at = k; }); if (at < 0) return; var gone = ICONS.splice(at, 1)[0]; ICON_NEXT = null; saveIcons(); shopSheet(); undoToast(function () { ICONS.splice(at, 0, gone); saveIcons(); shopSheet(); }); });
  /* a fresh start, only with a check: everything this device made is wiped, and the site begins again */
  sureTap($('#s-wipe'), wipeAll);
  var sh = $('#sheet .shot'); sh.addEventListener('change', function () { var f = sh.files && sh.files[0]; BACKTO = shopSheet; onShot(f); setTimeout(function () { sh.value = ''; }, 1500); });
  $$('#s-rec [data-i]').forEach(function (b) { b.addEventListener('click', function () { BACKTO = shopSheet; stepS(mine[+b.dataset.i]); }); });
  /* a poster made: deleted with a check, and ↶ for a moment to put it back (one already sent stays with the printer) */
  $$('#s-rec [data-rm]').forEach(function (b) { sureTap(b, function () { var n = mine[+b.dataset.rm], at = NOTES.indexOf(n); if (at < 0) return; NOTES.splice(at, 1); saveNotes(); shopSheet(); render(); undoToast(function () { NOTES.splice(at, 0, n); saveNotes(); shopSheet(); render(); }); }); });
  var sg = $('#s-sign'); if (sg) sg.addEventListener('click', function () { BACKTO = shopSheet; stepS(mine[0], null, 'sign'); });
  $('#s-qr').addEventListener('click', function () { boothSticker('novelglobal'); });
  $('#s-poster').addEventListener('click', function () {
    var b = this, st = $('#s-pst'); b.disabled = true; st.innerHTML = pips('sending');
    printers().then(function (list) {
      var wide = list.filter(function (p) { return +p.paper !== 58; }), p = prnPick(wide);
      if (!p) { st.innerHTML = pips('failed'); b.disabled = false; return; }
      return boothPoster(p.id, 512).then(function (cv) {
        var id = 'p' + Date.now().toString(36), body = { type: 'poster', lat: +map.lat.toFixed(4), lng: +map.lng.toFixed(4) };
        return send({ kind: 'record', code: code(id), body: JSON.stringify(body), lat: body.lat, lng: body.lng, dest: p.id, escpos: raster(cv), thumb: thumbOf(cv) }).then(function (j) { var n = { sent: { id: j.id, s: j.job ? j.job.status : j.status } }; st.innerHTML = pips(n.sent.s); follow(n, st); b.disabled = false; });
      });
    }).catch(function (e) { if (e && e.wait) st.textContent = waitSay(e); else st.innerHTML = pips(e && e.status ? 'failed' : 'outbox'); b.disabled = false; });
  });
  mine.slice(0, 30).forEach(function (n, i) { if (n.sent && n.sent.id) follow(n, document.getElementById('s-st-' + i), 29); });
  mine.slice(0, 30).forEach(function (n, i) { if (!n.sent || !n.sent.id) return; api('/receipts/' + n.sent.id).then(function (j) { if (!j) return; n.sent.s = j.job ? j.job.status : j.status; saveNotes(); var el = document.getElementById('s-st-' + i); if (el) el.innerHTML = pips(n.sent.s); }).catch(function () { /* later */ }); });
  printers().then(function (list) { var ul = $('#s-prn'); if (!ul) return; ul.innerHTML = list.length ? list.map(function (p) { return '<li><span class="li"><span>' + (p.ready ? '● ' : '○ ') + esc(prnWord(p)) + '</span><small>' + (p.queued ? p.queued + ' … ' : '') + (p.printed || 0) + ' ⎙</small></span></li>'; }).join('') : '<li class="empty">—</li>'; });
}
function packsHTML() {
  var p = function (k, g, t) { return '<button class="g' + (PACKS[k] ? ' on' : '') + '" data-pack="' + k + '" aria-label="' + t + '" title="' + t + '">' + glyph(g) + '</button>'; };
  return '<div class="row">' + p('terrain', 'map', 'Terrain') + p('field', 'guide', 'Field data') + '<button class="g" id="pk-out" aria-label="Save my noticings as a pack" title="Save my noticings as a pack">↓</button>' +
    '<label class="g" aria-label="Add a pack" title="Add a pack">+<input id="pk-in" type="file" accept=".json,application/json" hidden></label></div>';
}
function wirePacks() {
  $$('[data-pack]').forEach(function (b) { b.addEventListener('click', function () { PACKS[b.dataset.pack] = !PACKS[b.dataset.pack]; store.set('da.base.packs', PACKS); b.classList.toggle('on', PACKS[b.dataset.pack]); if (b.dataset.pack === 'field') { DB = null; dbP = null; } credit(); render(); }); });
  var o = $('#pk-out'); if (o) o.addEventListener('click', function () {
    var pack = { pack: 'novel.global/noticed', v: 2, at: Date.now(), notes: NOTES.map(function (n) { var c = {}; for (var k in n) if (k !== 'audio') c[k] = n[k]; return c; }), replies: REPLIES, songs: SONGS };
    var a = document.createElement('a'); a.download = 'novel-global-pack.json'; a.href = URL.createObjectURL(new Blob([JSON.stringify(pack)], { type: 'application/json' })); document.body.appendChild(a); a.click(); a.remove();
  });
  var i = $('#pk-in'); if (i) i.addEventListener('change', function () {
    var f = i.files[0]; if (!f) return; var fr = new FileReader();
    fr.onload = function () { try { var j = JSON.parse(fr.result), got = 0; (j.notes || []).forEach(function (n) { if (n && n.id && isFinite(n.lat) && isFinite(n.lng) && !NOTES.some(function (x) { return x.id === n.id; })) { n.mine = false; n.packed = 1; NOTES.push(n); got++; } }); (j.songs || []).forEach(function (s) { if (s && s.song) SONGS.push(s); }); store.set('da.base.songs', SONGS.slice(0, 24)); saveNotes(); toast('+' + got); render(); } catch (e) { toast('×'); } };
    fr.readAsText(f);
  });
}
/* ───────── the composer: an 80 mm piece built from what was made. Blocks stacked as a receipt is: a poster, the web, a song as its
   score, an icon, words, a rule, the eye. One chosen moves up or down, grows or shrinks, or goes (with a check); the piece undoes,
   resets, prints at novel.global, saves as a picture, or goes to the showcase ───────── */
var COMP = store.get('da.base.comp', null) || { blocks: [] }, COMP_UNDO = [], COMP_SEL = -1;
function compSave(before) { if (before) { COMP_UNDO.push(before); if (COMP_UNDO.length > 40) COMP_UNDO.shift(); } store.set('da.base.comp', COMP); }
function compEdit(fn) { var before = JSON.stringify(COMP); fn(); compSave(before); }
function compAdd(b) { compEdit(function () { b.size = b.size || 2; COMP.blocks.push(b); COMP_SEL = COMP.blocks.length - 1; }); }
var BLOCK_G = { poster: 'shop', web: 'jelly', song: 'radio', icon: 'pixel', text: 'sign', rule: 'tiles', eye: 'wish' };
/* a song as its score: four rows, a mark on each step that holds a cell, darker the longer it rings; its tempo and scale under */
function scoreArt(song, W) {
  var L = LEN(song), rows = song.tracks.length, cw = (W - 40) / L, rh = 26, c = document.createElement('canvas'); c.width = W; c.height = rows * rh + 64; var x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000'; x.strokeStyle = '#000';
  song.tracks.forEach(function (tr, r) {
    var y = 10 + r * rh + rh / 2; x.font = '14px ui-monospace, Menlo, monospace'; x.fillText(INS[tr.ins] ? INS[tr.ins].g : '·', 4, y + 5);
    x.lineWidth = 1; x.beginPath(); x.moveTo(30, y); x.lineTo(W - 6, y); x.setLineDash([1, 3]); x.stroke(); x.setLineDash([]);
    tr.steps.forEach(function (d, s) { if (!d) return; var cx = 34 + s * cw + cw / 2, rad = Math.max(2.5, Math.min(cw * 0.42, 6)); x.beginPath(); x.arc(cx, y - (d.d % 5 - 2) * 2.2, rad, 0, 7); x.fill(); });
  });
  for (var b = 0; b <= L; b += 16) { var bx = 34 + b * cw; x.fillRect(bx, 6, 1, rows * rh + 8); }
  x.font = '13px ui-monospace, Menlo, monospace'; var names = []; song.tracks.forEach(function (tr) { tr.steps.forEach(function (d) { if (d && names.indexOf(d.t) < 0) names.push(d.t); }); });
  x.fillText('♪ ' + song.bpm + ' · ' + song.scale + ' · ' + L + ' steps', 4, rows * rh + 32); x.fillText(names.slice(0, 4).join(' · ').slice(0, 60), 4, rows * rh + 52);
  return c;
}
function blockArt(b, W) {
  var w = Math.round(W * [0, 0.45, 0.72, 1][b.size || 2]);
  if (b.k === 'web') return webArt({ S: w, colour: false });
  if (b.k === 'song') { var s = b.song || SONG; return Promise.resolve(scoreArt(s, w)); }
  if (b.k === 'poster') { var n = NOTES.filter(function (x) { return x.id === b.ref; })[0]; if (!n) return Promise.resolve(null); var r = read({ id: n.id, say: n.say, tags: n.tags, spId: n.sp, lat: n.lat, lng: n.lng, wx: n.wx }); return slip(n, PHOTOS[n.id] || n.thumb || '', r, { art: (PHOTOS[n.id] || n.thumb) ? 'photo' : 'net', wish: !!n.wishText, show: { line: 1, life: 1, facts: 0, links: 0, code: 0 } }, w); }
  if (b.k === 'icon') { var ic = iconOf(b.ref); if (!ic) return Promise.resolve(null); return loadImg(ic.src).then(function (im) { var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, k = Math.round(W * [0, 0.25, 0.45, 0.7][b.size || 2]) / Math.max(iw, ih), c = document.createElement('canvas'); c.width = Math.round(iw * k); c.height = Math.round(ih * k); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false; x.drawImage(im, 0, 0, c.width, c.height); return c; }).catch(function () { return null; }); }
  var c = document.createElement('canvas'), x = c.getContext('2d'), F = function (px, bd) { return (bd ? 'bold ' : '') + px + 'px ui-monospace, Menlo, monospace'; };
  if (b.k === 'text') { var fs = [0, 18, 26, 38][b.size || 2]; x.font = F(fs, true); var lines = wrapText(x, b.t || '·', W - 8); c.width = W; c.height = lines.length * fs * 1.25 + 8; x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000'; x.font = F(fs, true); x.textBaseline = 'top'; lines.forEach(function (t, i) { x.fillText(t, 4, 4 + i * fs * 1.25); }); return Promise.resolve(c); }
  if (b.k === 'rule') { c.width = W; c.height = 18; x.fillStyle = '#fff'; x.fillRect(0, 0, W, 18); x.strokeStyle = '#000'; x.lineWidth = [0, 1, 2, 3][b.size || 2]; x.beginPath(); for (var i = 0; i <= W; i += 6) x.lineTo(i, 9 + Math.sin(i * 0.11) * 1.4); x.stroke(); return Promise.resolve(c); }
  if (b.k === 'eye') { var fz = [0, 14, 20, 28][b.size || 2]; x.font = F(fz); var ln = EYE_ASCII.split('\n'), ww = x.measureText(' <(   (o)   )>').width; c.width = W; c.height = ln.length * fz * 1.2 + 8; x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000'; x.font = F(fz); x.textBaseline = 'top'; ln.forEach(function (t, i) { x.fillText(t, (W - ww) / 2, 4 + i * fz * 1.2); }); return Promise.resolve(c); }
  return Promise.resolve(null);
}
/* the whole piece at 80 mm: its blocks centred, a breath between each, novel.global and the date at the head, a small code to the site at the foot */
function compose(W) {
  W = W || 512; var pad = 16;
  return Promise.all(COMP.blocks.map(function (b) { return blockArt(b, W - pad * 2); })).then(function (arts) {
    return qrLib().then(function (Q) {
      var q = null; if (Q) { try { q = Q(0, 'L'); q.addData(siteURL('showcase')); q.make(); } catch (e) { q = null; } }
      var mod = 3, qs = q ? q.getModuleCount() * mod : 0, H = 46, ys = [];
      arts.forEach(function (a) { ys.push(H); H += (a ? a.height : 0) + 18; }); H += Math.max(qs, 30) + 30;
      var c = document.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000'; x.textBaseline = 'top';
      x.font = '16px ui-monospace, Menlo, monospace'; x.fillText('novel.global', pad, 14); var dt = when(Date.now()); x.fillText(dt, W - pad - x.measureText(dt).width, 14);
      arts.forEach(function (a, i) { if (a) x.drawImage(a, Math.round((W - a.width) / 2), ys[i]); });
      if (q) { var n = q.getModuleCount(), ox = W - pad - qs, oy = H - qs - 16; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(ox + j * mod, oy + i * mod, mod, mod); }
      x.font = '13px ui-monospace, Menlo, monospace'; x.fillText(COMP.blocks.length + ' · ' + EYE_ASCII.split('\n')[1].trim(), pad, H - 34);
      var id = x.getImageData(0, 0, W, H), d = id.data; for (var k = 0; k < d.length; k += 4) { var v = d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11 < 150 ? 0 : 255; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255; } x.putImageData(id, 0, 0);
      return { c: c, ys: ys, arts: arts };
    });
  });
}
var PIECES = store.get('da.base.pieces', []), PIECES_SHARED = [];
function composer(el) {
  if (!el) return; var B = COMP.blocks;
  var add = function (k, g, t) { return '<button class="g" data-add="' + k + '" aria-label="' + t + '" title="' + t + '">' + glyph(g) + '</button>'; };
  el.innerHTML = '<div class="comp-pv" id="c-pv">' + (B.length ? '<canvas></canvas>' : '<p class="empty">80 mm</p>') + '</div>' +
    '<div class="lbl">ADD</div><div class="row">' + add('poster', 'shop', 'A poster') + add('web', 'jelly', 'The web') + add('song', 'radio', 'The song') + add('icon', 'pixel', 'An icon') + add('text', 'sign', 'Words') + add('rule', 'tiles', 'A rule') + add('eye', 'wish', 'The eye') + '</div>' +
    '<div class="pick" id="c-pick" hidden></div>' +
    (B.length ? '<div class="lbl">BLOCKS</div><div class="chips blocks">' + B.map(function (b, i) { return '<button data-b="' + i + '" class="' + (i === COMP_SEL ? 'on' : '') + '">' + (i + 1) + ' ' + glyph(BLOCK_G[b.k] || 'tiles') + '</button>'; }).join('') + '</div>' : '') +
    (B[COMP_SEL] ? '<div class="row"><button class="g" id="c-up" title="Up">↑</button><button class="g" id="c-dn" title="Down">↓</button><button class="g" id="c-sz" title="Smaller, larger">' + ['', 'S', 'M', 'L'][B[COMP_SEL].size || 2] + '</button><button class="g rm" id="c-rm" title="Take it off">×</button></div>' + (B[COMP_SEL].k === 'text' ? '<input id="c-text" class="say" maxlength="120" aria-label="Words" value="' + esc(B[COMP_SEL].t || '') + '">' : '') : '') +
    '<div class="lbl">PIECE</div><div class="row"><button class="g" id="c-undo" title="Undo"' + (COMP_UNDO.length ? '' : ' disabled') + '>↶</button><button class="g rm" id="c-reset" title="Start the piece again">⟲</button><span class="sp"></span><button class="g" id="c-dl" title="Save as a picture">⇩</button><button class="g" id="c-show" title="To the showcase">★</button><button class="g go" id="c-pr" title="Print at novel.global, 80 mm">' + glyph('print') + '</button><span id="c-st"></span></div>';
  var again = function () { composer(el); };
  if (B.length) compose(512).then(function (o) { var cv = $('#c-pv canvas', el); if (!cv) return; cv.width = o.c.width; cv.height = o.c.height; cv.getContext('2d').drawImage(o.c, 0, 0);
    cv.addEventListener('click', function (e) { var r = cv.getBoundingClientRect(), y = (e.clientY - r.top) * cv.height / r.height, hit = -1; o.ys.forEach(function (y0, i) { var a = o.arts[i]; if (a && y >= y0 && y <= y0 + a.height) hit = i; }); if (hit >= 0) { COMP_SEL = hit; again(); } }); });
  $$('[data-add]', el).forEach(function (b) { b.addEventListener('click', function () {
    var k = b.dataset.add, pick = $('#c-pick', el);
    if (k === 'web') return compAdd({ k: 'web' }), again();
    if (k === 'song') return compAdd({ k: 'song', song: JSON.parse(JSON.stringify(SONG)) }), again();
    if (k === 'text') return compAdd({ k: 'text', t: '' }), again();
    if (k === 'rule' || k === 'eye') return compAdd({ k: k }), again();
    var list = k === 'poster' ? NOTES.filter(function (n) { return n.mine !== false; }).slice(0, 20).map(function (n) { var p = PHOTOS[n.id] || n.thumb || ''; return '<button data-p="' + esc(n.id) + '" title="' + esc(n.cn || n.say || n.code) + '"' + (p ? ' style="background-image:url(\'' + esc(p) + '\')"' : '') + '>' + (p ? '' : esc((n.cn || n.say || '·').slice(0, 2))) + '</button>'; }) : ICONS.map(function (i) { return '<button data-p="' + esc(i.id) + '" title="' + esc(i.t || 'icon') + '"><img alt="" src="' + esc(i.src) + '"></button>'; });
    pick.innerHTML = list.length ? list.join('') : '<p class="empty">—</p>'; pick.hidden = false;
    $$('[data-p]', pick).forEach(function (p) { p.addEventListener('click', function () { compAdd({ k: k, ref: p.dataset.p }); again(); }); });
  }); });
  $$('[data-b]', el).forEach(function (b) { b.addEventListener('click', function () { COMP_SEL = COMP_SEL === +b.dataset.b ? -1 : +b.dataset.b; again(); }); });
  var mv = function (d) { compEdit(function () { var i = COMP_SEL, j = i + d; if (j < 0 || j >= B.length) return; var t = B[i]; B[i] = B[j]; B[j] = t; COMP_SEL = j; }); again(); };
  var u = $('#c-up', el); if (u) { u.addEventListener('click', function () { mv(-1); }); $('#c-dn', el).addEventListener('click', function () { mv(1); });
    $('#c-sz', el).addEventListener('click', function () { compEdit(function () { var b = B[COMP_SEL]; b.size = (b.size || 2) % 3 + 1; }); again(); });
    sureTap($('#c-rm', el), function () { compEdit(function () { B.splice(COMP_SEL, 1); COMP_SEL = -1; }); again(); }); }
  var ti = $('#c-text', el), tt = 0; if (ti) { ti.focus(); ti.addEventListener('input', function () { clearTimeout(tt); tt = setTimeout(function () { compEdit(function () { B[COMP_SEL].t = ti.value; }); compose(512).then(function (o) { var cv = $('#c-pv canvas', el); if (cv) { cv.width = o.c.width; cv.height = o.c.height; cv.getContext('2d').drawImage(o.c, 0, 0); } }); }, 350); }); }
  $('#c-undo', el).addEventListener('click', function () { if (!COMP_UNDO.length) return; COMP = JSON.parse(COMP_UNDO.pop()); store.set('da.base.comp', COMP); COMP_SEL = -1; again(); });
  sureTap($('#c-reset', el), function () { compEdit(function () { COMP.blocks = []; COMP_SEL = -1; }); again(); });
  $('#c-dl', el).addEventListener('click', function () { if (!B.length) return; compose(512).then(function (o) { download(o.c, 'novel-global-piece.png'); }); });
  $('#c-pr', el).addEventListener('click', function () { if (!B.length) return; var st = $('#c-st', el); st.innerHTML = pips('sending'); compose(512).then(function (o) {
    if (window.AURA) AURA.keepCanvas(o.c, 'A piece, ' + when(Date.now()).slice(0, 6));
    var id = 'k' + Date.now().toString(36), body = { type: 'piece', lat: +map.lat.toFixed(4), lng: +map.lng.toFixed(4), blocks: B.map(function (b) { return b.k; }) };
    return send({ kind: 'record', code: code(id), body: JSON.stringify(body), lat: body.lat, lng: body.lng, dest: 'novelglobal', escpos: raster(o.c), thumb: thumbOf(o.c) }).then(function (j) { var n = { sent: { id: j.id, s: j.job ? j.job.status : j.status } }; st.innerHTML = pips(n.sent.s); follow(n, st); });
  }).catch(function (e) { if (e && e.wait) st.textContent = waitSay(e); else st.innerHTML = pips(e && e.status ? 'failed' : 'outbox'); }); });
  /* to the showcase: kept here at once, and sent to be shown to everyone once approved */
  $('#c-show', el).addEventListener('click', function () { if (!B.length) return; compose(512).then(function (o) {
    var jpg = o.c.toDataURL('image/jpeg', 0.8); PIECES.unshift({ id: 'k' + Date.now().toString(36), at: Date.now(), src: jpg, blocks: B.map(function (b) { return b.k; }) }); while (PIECES.length > 8) PIECES.pop(); if (!store.set('da.base.pieces', PIECES)) { PIECES.pop(); store.set('da.base.pieces', PIECES); }
    var body = { type: 'piece', lat: +map.lat.toFixed(4), lng: +map.lng.toFixed(4), blocks: B.map(function (b) { return b.k; }) };
    send({ kind: 'record', code: code(PIECES[0].id), body: JSON.stringify(body), lat: body.lat, lng: body.lng, dest: '', photo: jpg.length < 400e3 ? jpg : undefined }).catch(function () { /* kept here */ });
    location.hash = 'showcase';
  }); });
}
/* ───────── the showcase: on the start's blueprint paper. The piece most recent is the hero, large; beside it the journey (the web
   of one's own path, in colour); then every piece kept here, and the pieces others made, once shown ───────── */
function showcaseSheet() {
  dockOn(''); BACKTO = null; PAGE = showcaseSheet; PAGEHASH = 'showcase';
  var all = PIECES.map(function (p) { return { src: p.src, at: p.at, mine: true }; }).concat(PIECES_SHARED), hero = all[0];
  open('<div class="hd"><span class="hg">★</span><span class="sp"></span><button class="x" aria-label="Back" title="Back">←</button></div>' +
    '<div class="show-grid"><div class="show-hero">' + (hero ? '<img alt="" src="' + esc(hero.src) + '" id="sh-hero">' : '<p class="empty">★</p>') + '</div>' +
    '<div class="show-side"><div class="lbl">JOURNEY</div><div class="show-web"><canvas id="sh-web"></canvas></div>' +
    '<div class="lbl">PIECES</div><div class="show-strip">' + all.map(function (p, i) { return '<button data-sh="' + i + '"' + (i === 0 ? ' class="on"' : '') + '><img alt="" src="' + esc(p.src) + '"></button>'; }).join('') + '</div></div></div>', false, 'wide show');
  BACKTO = function () { location.hash = 'print'; }; backKey();
  $$('[data-sh]').forEach(function (b) { b.addEventListener('click', function () { var p = all[+b.dataset.sh]; $('#sh-hero').src = p.src; $$('[data-sh]').forEach(function (o) { o.classList.toggle('on', o === b); }); }); });
  webArt({ S: 640, colour: true }).then(function (a) { var cv = $('#sh-web'); if (!cv) return; cv.width = a.width; cv.height = a.height; cv.getContext('2d').drawImage(a, 0, 0); });
}
/* ───────── icons: pixel art made here, packs added, sprites and GIFs of one's own. Chosen on a poster, an icon is stamped in the
   corner of its art and stands for it on the map. Kept on the device; a pack goes out as a file and comes in from one ───────── */
var ICONS = store.get('da.base.icons', []), ICON_NEXT = null;
function saveIcons() { while (ICONS.length > 48) ICONS.pop(); if (!store.set('da.base.icons', ICONS)) { ICONS.pop(); store.set('da.base.icons', ICONS); } }
function addIcon(src, t, pack) { if (!src || ICONS.some(function (i) { return i.src === src; })) return null; var ic = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), src: src, t: t || '', pack: pack || '' }; ICONS.unshift(ic); saveIcons(); return ic; }
function pngOf(im, N) { var w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height, k = Math.min(1, N / Math.max(w0, h0)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k)); var x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/png'); }
function iconFiles(files, done) {
  var list = Array.prototype.slice.call(files || []), left = list.length, got = 0; if (!left) return;
  var fin = function () { if (--left === 0 && done) done(got); };
  list.forEach(function (f) {
    var fr = new FileReader();
    if (/json/.test(f.type) || /\.json$/i.test(f.name)) { fr.onload = function () { try { var j = JSON.parse(fr.result); (j.icons || []).forEach(function (i) { if (i && /^data:image\//.test(i.src || '') && addIcon(i.src, i.t, j.name || f.name)) got++; }); } catch (e) { /* not a pack */ } fin(); }; fr.readAsText(f); return; }
    if (!/^image\//.test(f.type) || f.size > 400e3) { fin(); return; }
    fr.onload = function () {
      if (/gif|svg/.test(f.type)) { if (addIcon(fr.result, f.name.replace(/\.\w+$/, ''))) got++; fin(); return; }
      loadImg(fr.result).then(function (im) { if (addIcon(pngOf(im, 96), f.name.replace(/\.\w+$/, ''))) got++; fin(); }).catch(fin);
    };
    fr.readAsDataURL(f);
  });
}
function iconsRow(sel, id) { return '<div class="icons" id="' + id + '">' + ICONS.map(function (i) { return '<button data-ic="' + esc(i.id) + '" class="' + (i.src === sel ? 'on' : '') + '" title="' + esc(i.t || 'icon') + '"><img alt="" src="' + esc(i.src) + '"></button>'; }).join('') + '</div>'; }
var iconOf = function (id) { return ICONS.filter(function (i) { return i.id === id; })[0]; };
/* ───────── the pixel board: paste, drop or pick a picture; it comes back as wonky pixels. Three frames make it move ───────── */
var board = { frames: [], i: 0, cells: 40, tones: 2, anim: 0 };
function boardSheet() {
  open(head('pixel') +
    '<label class="board" id="pb" aria-label="Paste, drop or pick a picture"><span class="plus">+</span><input id="pb-in" type="file" accept="image/*" hidden></label>' +
    '<div class="frames" id="pb-f"></div>' +
    '<div class="seg" id="pb-c" style="margin-top:10px"><button data-v="24">24</button><button data-v="40">40</button><button data-v="64">64</button><button data-v="128">128</button></div>' +
    '<div class="seg" id="pb-t" style="margin-top:6px"><button data-v="2">■□</button><button data-v="4">■▪□</button><button data-v="8">RGB</button></div>' +
    '<div class="row" style="margin-top:10px"><button class="k" id="pb-anim" aria-label="Animate" title="Animate">▶</button><button class="k" id="pb-save" aria-label="Save" title="Save">↓</button><button class="k" id="pb-gif" aria-label="Save it moving, as a GIF" title="Save it moving, as a GIF">⇩</button><button class="k" id="pb-print" aria-label="Print" title="Print">⎙</button><button class="k" id="pb-icon" aria-label="Make it an icon for posters" title="Make it an icon for posters">◫</button></div>');
  var add = function (file) { if (!file || !/^image\//.test(file.type)) return; var u = URL.createObjectURL(file); loadImg(u).then(function (im) { if (board.frames.length >= 3) board.frames.shift(); board.frames.push(im); board.i = board.frames.length - 1; paint(); }); };
  var paint = function () {
    $$('#pb-c button').forEach(function (b) { b.classList.toggle('on', +b.dataset.v === board.cells); });
    $$('#pb-t button').forEach(function (b) { b.classList.toggle('on', +b.dataset.v === board.tones); });
    var pb = $('#pb'); if (!pb) return; if (!board.frames.length) return;
    board.out = board.frames.map(function (im, i) { return pixelArt(im, board.cells, board.tones, Math.max(4, Math.round(320 / board.cells)), 11 + i * 7); });
    Array.prototype.slice.call(pb.childNodes).forEach(function (c) { if (c.tagName !== 'INPUT') pb.removeChild(c); }); pb.insertBefore(board.out[board.i], pb.firstChild);
    $('#pb-f').innerHTML = board.out.map(function (c, i) { return '<button class="' + (i === board.i ? 'on' : '') + '" data-i="' + i + '" style="background-image:url(' + c.toDataURL() + ')"></button>'; }).join('');
    $$('#pb-f button').forEach(function (b) { b.addEventListener('click', function () { board.i = +b.dataset.i; paint(); }); });
  };
  $('#pb-in').addEventListener('change', function () { add(this.files[0]); });
  var pb = $('#pb'); pb.addEventListener('dragover', function (e) { e.preventDefault(); }); pb.addEventListener('drop', function (e) { e.preventDefault(); add(e.dataTransfer.files[0]); });
  $$('#pb-c button').forEach(function (b) { b.addEventListener('click', function () { board.cells = +b.dataset.v; paint(); }); });
  $$('#pb-t button').forEach(function (b) { b.addEventListener('click', function () { board.tones = +b.dataset.v; paint(); }); });
  $('#pb-anim').addEventListener('click', function () { if (board.anim) { clearInterval(board.anim); board.anim = 0; return; } if (board.frames.length === 1) { board.frames = [board.frames[0], board.frames[0], board.frames[0]]; }   /* one picture: three wonky takes of it, a sprite */ board.anim = setInterval(function () { if (!$('#pb')) { clearInterval(board.anim); board.anim = 0; return; } board.i = (board.i + 1) % board.frames.length; paint(); }, 333); });
  /* the sprite, moving, as a GIF: its frames in their one bit or greys, through gifenc */
  $('#pb-gif').addEventListener('click', function () { if (!board.out) return; lib('gifenc', function () { return window.gifenc; }).then(function (ok) {
    if (!ok) return; var G = window.gifenc, enc = G.GIFEncoder(), fr = board.out.length > 1 ? board.out : [board.out[0], board.out[0]];
    fr.forEach(function (c) { var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, pal = G.quantize(d, 16), idx = G.applyPalette(d, pal); enc.writeFrame(idx, c.width, c.height, { palette: pal, delay: 260 }); });
    enc.finish(); var blob = new Blob([enc.bytes()], { type: 'image/gif' }), a = document.createElement('a'); a.download = 'novel-global-pixels.gif'; a.href = URL.createObjectURL(blob); document.body.appendChild(a); a.click(); a.remove(); window.__lastGif = blob.size;
  }); });
  /* the pixel art, or the sprite moving, becomes an icon in PRINT, to go on a poster and stand for it on the map */
  $('#pb-icon').addEventListener('click', function () {
    if (!board.out) return; var b = this, done = function (src) { var ic = addIcon(src, 'pixels'); if (ic) { ICON_NEXT = ic.id; b.classList.add('on'); setTimeout(function () { b.classList.remove('on'); }, 600); } window.__lastIcon = src.slice(0, 20); };
    if (board.out.length > 1) lib('gifenc', function () { return window.gifenc; }).then(function (ok) {
      if (!ok) { done(pngOf(board.out[board.i], 128)); return; }
      var G = window.gifenc, enc = G.GIFEncoder(); board.out.forEach(function (c0) { var c = document.createElement('canvas'), k = Math.min(1, 128 / c0.width); c.width = Math.round(c0.width * k); c.height = Math.round(c0.height * k); var x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c0, 0, 0, c.width, c.height); var d = x.getImageData(0, 0, c.width, c.height).data, pal = G.quantize(d, 16), idx = G.applyPalette(d, pal); enc.writeFrame(idx, c.width, c.height, { palette: pal, delay: 260 }); });
      enc.finish(); var fr = new FileReader(); fr.onload = function () { done(fr.result); }; fr.readAsDataURL(new Blob([enc.bytes()], { type: 'image/gif' }));
    }); else done(pngOf(board.out[board.i], 128));
  });
  $('#pb-save').addEventListener('click', function () { if (!board.out) return; var c = board.out[board.i]; var a = document.createElement('a'); a.download = 'novel-global-pixels.png'; a.href = c.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove(); });
  $('#pb-print').addEventListener('click', function () { if (!board.out) return; var n = { id: 'p' + Date.now().toString(36), at: Date.now(), lat: map.lat, lng: map.lng, say: '', tags: [], mine: true }; n.code = code(n.id); stepS(n, pixelArt(board.frames[board.i], board.cells, 2, 8, 11 + board.i * 7)); });
  paint();
}
/* a picture pasted anywhere in the base opens the pixel board; while the aura is open it is the aura's, which puts it on the poster in hand */
document.addEventListener('paste', function (e) {
  if (window.AURA && window.AURA.awake && window.AURA.awake()) return;
  var items = (e.clipboardData && e.clipboardData.items) || []; for (var i = 0; i < items.length; i++) if (items[i].type.indexOf('image') === 0) {
    if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    loadImg(URL.createObjectURL(items[i].getAsFile())).then(function (im) {
      board.frames.push(im); if (board.frames.length > 3) board.frames.shift(); board.i = board.frames.length - 1;
      if (location.hash === '#pixel') boardSheet(); else location.hash = 'pixel';
    });
    e.preventDefault(); return;
  }
});

/* ───────── wiring ───────── */
/* ───────── the booth (#booth, or #booth=<printer>): a printer's own page, reached by the QR sticker on it. Nothing but a photograph,
   then stickers and words, then the print, with a small code on it that opens the site. Two ways on: again, or novel.global.
   The photograph is made ready for the printer's dots (levels, dot gain, sharpening, then Atkinson's dither by CanvasDither) ───────── */
var BTH = null, ditherP = null;
function ditherLib() { if (window.CanvasDither) return Promise.resolve(window.CanvasDither); if (!ditherP) ditherP = new Promise(function (res) { var s = document.createElement('script'); s.src = 'vendor/canvas-dither.js'; s.onload = function () { res(window.CanvasDither || null); }; s.onerror = function () { res(null); }; document.head.appendChild(s); }); return ditherP; }
var siteURL = function (h) { var base = /\.workers\.dev$|localhost|\.test$/.test(location.hostname) ? location.origin + '/' : (B.portal || location.origin + '/'); return base.replace(/#.*$/, '') + (h ? '#' + h : ''); };
var EYE_ASCII = '   _.-~~~~-._\n <(   (o)   )>\n   \'-.____.-\'\n    \' \' \' \'';
var STICKERS = ['*', '<3', '<(o)>', '~~~', ':)', '\\o/', '+'];
/* novel.global's mark, small, at the booth's head: a square and a circle */
var BHEAD = null;   // the booth's head: the mark and its name, set below
var MARK_SVG = '<svg class="mk" viewBox="0 0 237 112" aria-hidden="true"><rect x="10" y="10" width="91.6" height="92" fill="currentColor"/><circle cx="178.3" cy="56.5" r="48.8" fill="#E25C40"/></svg>';
BHEAD = '<a class="bm" href="./" aria-label="Back to novel.global">' + MARK_SVG + '<b>novel.global</b></a>';
/* the booth let go of: back to novel.global where it was, the sky and the sound never stopped (on the base alone, the page again) */
function boothClose() {
  clearTimeout(BTH && BTH.home); clearTimeout(BTH && BTH.t); var el = $('#booth');
  if (!document.getElementById('aura')) { document.body.classList.remove('booth'); location.href = siteURL(); return; }
  BTH = null; document.body.classList.remove('booth'); soundBack(); try { window.dispatchEvent(new Event('ng-level')); } catch (e) { /* old */ } if (el) { el.classList.remove('done'); el.innerHTML = ''; }
  history.replaceState(null, '', location.pathname + location.search); window.scrollTo(0, 0);
}
function beatK(k) { try { fetch('/api/beat?k=' + k, { keepalive: true }).catch(function () {}); } catch (e) { /* uncounted */ } }
/* the booth opened on a photo already chosen (the eye in the middle): no second touch */
function boothWith(file) { if (!BTH) boothOn(); boothPic(file); }   // no #booth in the address: a reload (after a save, say) lands back on the site
function boothOn(dest) {
  beatK('booth-open');
  BTH = { dest: dest || 'novelglobal', im: null, st: [], words: '', pick: 0, paper: 512 };
  document.body.classList.add('booth'); sheet.hidden = true;
  var el = $('#booth') || document.body.appendChild(Object.assign(document.createElement('main'), { id: 'booth' }));
  /* opened without a printer named (from the start's print disc): the one chosen on this phone, else one listening now; and every
     printer listening, to choose from, when there is more than one */
  printers().then(function (l) { if (!dest) { var q = prnPick(l); if (q) BTH.dest = q.id; } var p = l.filter(function (x) { return x.id === BTH.dest; })[0]; if (p && +p.paper === 58) BTH.paper = 384;
    var on = l.filter(function (x) { return x.ready; }); if (dest || on.length < 2) return; var nv = $('#booth .bp'); if (!nv) return;
    nv.innerHTML = on.map(function (p) { return '<button type="button" data-bp="' + esc(p.id) + '" class="' + (p.id === BTH.dest ? 'on' : '') + '">' + esc(prnWord(p)) + '</button>'; }).join('');
    $$('[data-bp]', nv).forEach(function (b) { b.addEventListener('click', function () { BTH.dest = b.dataset.bp; store.set('da.base.printer', BTH.dest); BTH.paper = +((on.filter(function (p) { return p.id === BTH.dest; })[0] || {}).paper) === 58 ? 384 : 512; $$('[data-bp]', nv).forEach(function (q) { q.classList.toggle('on', q === b); }); }); }); }).catch(function () {});
  boothStart(el);
}
/* the Irukandji, as the aura draws it: the same bell, its eye in dots with the pupil ringed, four dots along the rim, four strings of
   stinging beads. It pulses and drifts, its eye follows a finger and blinks; touched, it jets */
function boothJel(cls) {
  var w = 36, h = 60, NR = 56, bell = [], i, j, f = function (n) { return n.toFixed(1); };
  for (i = 0; i <= NR; i++) { var u = (i % NR) / NR, X, Y; if (u < 0.8) { var a = Math.PI * (1 - u / 0.8), ca = Math.cos(a), sa = Math.sin(a); X = Math.pow(Math.abs(ca), 0.55) * (ca < 0 ? -1 : 1) * w; Y = -Math.pow(sa, 0.42) * h * (0.94 + 0.06 * sa); } else { var s = (u - 0.8) / 0.2; X = w - 2 * w * s; Y = -Math.sin(s * Math.PI) * h * 0.09; } bell.push(f(X) + ' ' + f(Y)); }
  var bp = 'M' + bell.join('L') + 'Z', ey = -h * 0.5, ew = w * 0.74, eh = h * 0.27, pr = eh * 0.95, eye = '';
  for (i = 0; i < 30; i++) { var v = i / 30 * Math.PI * 2, su = Math.sin(v); eye += '<circle cx="' + f(Math.cos(v) * ew) + '" cy="' + f(su * eh * (0.35 + 0.65 * Math.abs(su))) + '" r="1.15"/>'; }
  var tents = [0, 1, 2, 3].map(function (k) { var x0 = (k - 1.5) / 1.5 * w * 0.82, sw = (k % 2 ? 1 : -1) * 9, P = [[x0, -1], [x0 + sw, 50], [x0 - sw * 1.2, 110], [x0 + sw * 0.4, 175]], bez = function (t) { var m = 1 - t; return [0, 1].map(function (q) { return m * m * m * P[0][q] + 3 * m * m * t * P[1][q] + 3 * m * t * t * P[2][q] + t * t * t * P[3][q]; }); }, beads = '';
    for (j = 4; j < 28; j += 2) { var p = bez(j / 28); beads += '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="' + (j % 6 === 0 ? 2.1 : 1.2) + '"/>'; }
    return '<g class="t t' + k + '"><path d="M' + P.map(function (q) { return f(q[0]) + ' ' + f(q[1]); }).join(' ').replace(/^(\S+ \S+) /, '$1C') + '"/>' + beads + '</g>'; }).join('');
  var rim = [-0.62, -0.22, 0.22, 0.62].map(function (q) { return '<circle cx="' + f(q * w) + '" cy="' + f(-h * 0.1) + '" r="1.7"/>'; }).join('');
  return '<svg class="bt-jel' + (cls ? ' ' + cls : '') + '" viewBox="-80 -90 160 270" aria-hidden="true"><defs><radialGradient id="bt-gl"><stop offset="0" stop-color="#F4F1E8" stop-opacity=".16"/><stop offset="1" stop-color="#F4F1E8" stop-opacity="0"/></radialGradient></defs>' +
    '<g class="sw"><circle class="gw" cx="0" cy="-30" r="70" fill="url(#bt-gl)"/><g class="tn">' + tents + '</g>' +
    '<g class="bl"><path class="b" d="' + bp + '"/><path class="b2" d="' + bp + '" transform="translate(1.2 .8)"/>' + rim + '</g>' +
    '<g class="ey" transform="translate(0 ' + f(ey) + ')"><g class="lid"><g class="ed">' + eye + '</g><g class="ir"><circle class="p" r="' + f(pr * 0.42) + '"/><circle class="pr" r="' + f(pr) + '"/></g></g></g></g></svg>';
}
/* its eye alive: it follows a finger or the pointer, and left alone looks about and blinks now and then */
function boothEye(el) {
  var sv = el && el.querySelector('.bt-jel'); if (!sv || !BTH) return; var ir = sv.querySelector('.ir'), lid = sv.querySelector('.lid');
  var live = function () { return BTH && document.body.contains(sv); }, look = function (x, y) { ir.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; };
  var blink = function () { lid.classList.add('shut'); setTimeout(function () { lid.classList.remove('shut'); }, 170); };
  var idle = function () { if (!live()) return; if (Date.now() - (BTH.moved || 0) > 1800) { if (Math.random() < 0.25) blink(); else look((Math.random() * 2 - 1) * 9, (Math.random() * 2 - 1) * 2); } BTH.eyeT = setTimeout(idle, 1300 + Math.random() * 2400); };
  el.__eye = function (e) { if (!live()) return; var r = sv.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * 0.22, dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160); look(dx / d * 9 * k, dy / d * 2.4 * k); BTH.moved = Date.now(); };
  if (!el.__eyeOn) { el.__eyeOn = 1; addEventListener('pointermove', function (e) { if (el.__eye) el.__eye(e); }, { passive: true }); addEventListener('pointerdown', function (e) { if (el.__eye) el.__eye(e); }, { passive: true }); }
  clearTimeout(BTH.eyeT); BTH.eyeT = setTimeout(idle, 900);
}
/* a pixel piece made another way, by its version: as it is, bold, hollow, set in a black block, mirrored four ways, its rows
   broken and slid, tiled; ink only, so each still prints clean */
function pixVary(src, v) {
  v = (v || 0) % 7; if (!v) return src; var w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, on = function (x, y) { return x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 100 && d[(y * w + x) * 4] < 160; };
  var o = document.createElement('canvas'), W = v === 4 || v === 6 ? w * 2 : w, H = v === 4 || v === 6 ? h * 2 : h; o.width = W; o.height = H; var g = o.getContext('2d'); g.fillStyle = '#000';
  var put = function (x, y) { g.fillRect(x, y, 1, 1); }, x, y;
  if (v === 1) { for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (on(x, y) || on(x - 1, y) || on(x, y - 1) || on(x + 1, y) || on(x, y + 1)) put(x, y); }
  else if (v === 2) { for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (on(x, y) && !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1))) put(x, y); }
  else if (v === 3) { for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (!on(x, y)) put(x, y); }
  else if (v === 4) { for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (on(x, y)) { put(x, y); put(W - 1 - x, y); put(x, H - 1 - y); put(W - 1 - x, H - 1 - y); } }
  else if (v === 5) { for (y = 0; y < h; y++) { var sh = (y * 7919) % 5 - 2; if ((y >> 2) % 2) sh *= 2; for (x = 0; x < w; x++) if (on(x, y)) put((x + sh + w) % w, y); } }
  else { for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (on(x, y)) { put(x, y); put(x + w, y + h); if ((x + y) % 2) { put(x + w, y); put(x, y + h); } } }
  return o;
}
function boothJet(j) { if (!j) return; var l = j.querySelector('.lid'); j.classList.remove('jet'); void j.getBoundingClientRect(); j.classList.add('jet'); if (l) { l.classList.add('shut'); setTimeout(function () { l.classList.remove('shut'); }, 180); } }
/* the water it floats in, behind it and quiet: marine snow sinking, two broken strands of stinging
   beads going by. Made new each time, never the same twice */
function boothSea() {
  var r = function (a, b) { return a + Math.random() * (b - a); }, f = function (n) { return n.toFixed(1); }, s = '', i;
  for (i = 0; i < 30; i++) { var d = r(22, 48); s += '<i style="--l:' + f(r(0, 100)) + '%;--s:' + f(r(1, 2.6)) + 'px;--d:' + f(d) + 's;--dl:-' + f(r(0, d)) + 's;--o:' + r(0.12, 0.45).toFixed(2) + ';--x:' + f(r(-40, 40)) + 'px"></i>'; }
  for (i = 0; i < 2; i++) s += '<u style="left:' + f(r(10, 85)) + '%;--d:' + f(r(50, 80)) + 's;--dl:-' + f(r(0, 50)) + 's"></u>';
  return '<div class="bt-sea" aria-hidden="true">' + s + '</div>';
}
function boothStart(el) {
  el = el || $('#booth'); if (!el.__head) { el.__head = 1; el.addEventListener('click', function (e) { if (e.target.closest('.bm, #bt-site')) { e.preventDefault(); boothClose(); } }); } BTH.im = null; BTH.big = null; BTH.file = null; BTH.px = null; BTH.st = []; BTH.words = ''; BTH.sent = null;
  clearTimeout(BTH.t);
  /* one touch: the jellyfish's eye. A phone then offers its camera or its photos; a computer, a file */
  el.innerHTML = '<label class="eye" aria-label="A photo">' + boothJel() + '<input type="file" accept="image/*" hidden></label><nav class="bp" aria-label="Which printer"></nav>' + boothSea();
  $$('input', el).forEach(function (inp) { inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (f) boothPic(f); setTimeout(function () { inp.value = ''; }, 1500); }); });
  var lb = $('.eye', el); lb.addEventListener('click', function () { boothJet($('.bt-jel', lb)); });
  boothEye(el);
}
function boothPic(file) {
  document.body.classList.add('busy'); var url = URL.createObjectURL(file);
  loadImg(url).catch(function () { return window.createImageBitmap ? createImageBitmap(file) : Promise.reject(); }).then(function (im) {
    document.body.classList.remove('busy'); var w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height, k = Math.min(1, 1600 / Math.max(w0, h0));
    var c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); BTH.im = c; BTH.file = file;
    var k2 = Math.min(1, 3200 / Math.max(w0, h0)), g = document.createElement('canvas'); g.width = Math.round(w0 * k2); g.height = Math.round(h0 * k2); g.getContext('2d').drawImage(im, 0, 0, g.width, g.height); BTH.big = g; boothEdit();
  }).catch(function () { document.body.classList.remove('busy'); toast('×'); });
}
/* the photograph made ready for the printer's dots: stretched to its own darkest and lightest, lifted for the spread of a hot dot,
   sharpened a little, then dithered. Stickers go on after, crisp */
/* every photograph that goes on paper is made ready for the dots the same way: stretched to its own darkest and lightest (a flat
   one is left as it is), lifted for the spread of a hot dot, sharpened a little, then dithered (CanvasDither's Atkinson) */
/* ───────── print quality: five ways a print can be made, each a set of tweaks the approval page can change one by one ─────────
   clip: how much of the darkest and lightest is let go when the tones are stretched (%); gamma: the mid-tones, higher darker; contrast: an S-curve on top (0 to 1); sharpen: the edges lifted (0 to 2);
   dither: atkinson (clean, bright), floyd (fuller, holds the darks), bayer (an even screen), none (black or white at half);
   lineCut: words and lines below this lightness print black (higher: bolder, fewer faint greys lost); bolden: dots added round
   words and lines (0 to 2); minText: the smallest words on a slip, in dots at 512 wide */
var PQ_SETS = window.THERMAL.SETS;
var PQ_IN = null; siteOf().then(function (s) { try { PQ_IN = s && s.printq ? JSON.parse(s.printq) : null; } catch (e) { PQ_IN = null; } });
/* ───────── styles: the house's own, those curated on the approval page from artists' packs, and one's own kept on this phone ─────────
   (thermal.js holds what a style is and checks every one) */
var TH = window.THERMAL, STY_SITE = [], PSTY = null;
siteOf().then(function (s) { var out = []; try { var j = s && s.styles ? JSON.parse(s.styles) : null; ((j && j.packs) || []).forEach(function (p) { var pk = TH.pack(p), off = p.off || []; if (pk) pk.styles.forEach(function (st) { if (off.indexOf(st.id) < 0) { st.pack = pk.name; out.push(st); } }); }); } catch (e) { out = []; } STY_SITE = out; });
function stylesAll() { var seen = {}, mine = (store.get('da.styles.mine', []) || []).map(TH.clean).filter(Boolean); mine.forEach(function (q) { q.mine = 1; });
  return TH.HOUSE.concat(STY_SITE, mine).filter(function (q) { if (seen[q.id]) return false; seen[q.id] = 1; return true; }); }
function styleBy(id) { var all = stylesAll(); return all.filter(function (q) { return q.id === id; })[0] || all[0]; }
function styleOn() { return store.get('da.style', 'house') || 'house'; }
/* one's own: kept on this phone (twelve at most), an edit of any style */
function styleKeep(st) { var c = TH.clean(st); if (!c) return null; var mine = (store.get('da.styles.mine', []) || []).filter(function (q) { return q.id !== c.id; }); mine.push(c); store.set('da.styles.mine', mine.slice(-12)); return c; }
function styleDrop(id) { store.set('da.styles.mine', (store.get('da.styles.mine', []) || []).filter(function (q) { return q.id !== id; })); if (styleOn() === id) store.set('da.style', 'house'); }
/* the style a print is being made in (the aura sets its poster's while it prints); else the one chosen on this phone */
function printStyle(st) { PSTY = st || null; }
function styleNow() { return PSTY || styleBy(styleOn()); }
/* the set, its tweaks from the approval page, the curve measured there (which stands for the set's mid-tones), then the style's own photograph */
/* the dial on the print device (light, detail, contrast), kept on this phone, on top of everything for this phone's prints */
function dial(d) { if (d !== undefined) store.set('da.dial', d && TH.DIAL.some(function (k) { return +d[k]; }) ? d : null); return store.get('da.dial', null) || null; }
function pq() { var st = styleNow(), out = TH.dial(TH.settle(PQ_IN, st && st.photo), dial()); out.size = st ? st.size : 1.3; return out; }
var dots = function (L, W, H, how) { return TH.dots(L, W, H, how); };
function printReady(x, W, H, D, grey) {
  /* the tones made ready the one way the approval page's TUNE slip shows them (thermal.js), then the dots. The printer's own greys only
     where the slip keeps them (grey: the booth); everywhere else they are laid as dots */
  var Q = pq(); if (Q.dither === 'grey' && !grey) Q.dither = 'fs'; var img = x.getImageData(0, 0, W, H), d = img.data, n = W * H, L = TH.luma(d, n), i, l, how = TH.tone(L, W, H, Q); printReady.how = how;
  /* CanvasDither's Atkinson when it is here and asked for; the others (and Atkinson without it) done here */
  if (how === 'atkinson' && D) { for (l = 0, i = 0; l < n; l++, i += 4) d[i] = d[i + 1] = d[i + 2] = L[l]; D.atkinson(img); x.putImageData(img, 0, 0); return; }
  dots(L, W, H, how); for (l = 0, i = 0; l < n; l++, i += 4) { d[i] = d[i + 1] = d[i + 2] = L[l]; d[i + 3] = 255; }
  x.putImageData(img, 0, 0);
}
/* words and line work made pure: black below the cut, white above, then made a dot or two bolder (keep: a rectangle left as it is, the photograph) */
function inkPass(x, W, H, keep) {
  var Q = pq(), img = x.getImageData(0, 0, W, H), d = img.data, n = W * H, k = new Uint8Array(n), cut = Math.max(120, Math.min(250, +Q.lineCut || 200)), bo = Math.max(0, Math.min(2, Math.round(+Q.bolden || 0))), i, l;
  var inK = function (l2) { if (!keep) return false; var px = l2 % W, py = (l2 / W) | 0; return px >= keep[0] && px < keep[0] + keep[2] && py >= keep[1] && py < keep[1] + keep[3]; };
  for (l = 0, i = 0; l < n; l++, i += 4) k[l] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 < cut ? 1 : 0;
  for (var r = 0; r < bo; r++) { var k2 = k.slice(); for (l = 0; l < n; l++) if (!k[l]) { var px = l % W; if ((px > 0 && k[l - 1]) || (px < W - 1 && k[l + 1]) || (l >= W && k[l - W]) || (l < n - W && k[l + W])) k2[l] = 1; } k = k2; }
  for (l = 0, i = 0; l < n; l++, i += 4) { if (inK(l)) continue; d[i] = d[i + 1] = d[i + 2] = k[l] ? 0 : 255; d[i + 3] = 255; }
  x.putImageData(img, 0, 0);
}
function forPrint(src, W, D, grey) {
  var H = Math.round(src.height * W / src.width), c = document.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(src, 0, 0, W, H); printReady(x, W, H, D, grey); c.how = printReady.how; c.grey = c.how === 'grey'; var mr = Math.max(6, Math.round(W * 0.022)); moonMark(x, W - mr * 2.2, H - mr * 2.2, mr, '#000', (window.NG && NG.map && NG.map.lat) || -37.8); return c;
}
function drawStickers(x, W, H, ink) {
  BTH.st.forEach(function (s) {
    if (s.img) { var z = Math.round(W * 0.26), sm = x.imageSmoothingEnabled; x.imageSmoothingEnabled = false; x.drawImage(s.img, Math.round(s.x * W - z / 2), Math.round(s.y * H - z / 2), z, z); x.imageSmoothingEnabled = sm; return; }
    var f = Math.round(W * 0.1); x.font = 'bold ' + f + 'px ui-monospace, Menlo, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = Math.max(3, f * 0.22); x.strokeStyle = '#fff'; x.strokeText(s.t, s.x * W, s.y * H); x.fillStyle = ink; x.fillText(s.t, s.x * W, s.y * H);
  });
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
}
function boothEdit() {
  var el = $('#booth'); BTH.code = code('b' + Date.now().toString(36) + '|' + Date.now());
  /* the pixel things: the studio's own kinds (jellyfish, moon, coral, rubbish, clips), each touch a new one of its kind, placed on the photo */
  var kinds = window.AURA && AURA.pix && AURA.pixKinds ? AURA.pixKinds : null; BTH.seeds = BTH.seeds || (kinds || []).map(function () { return 1 + Math.floor(Math.random() * 400); });
  var MK = kinds ? kinds.concat(AURA.pixStamps || []) : [], MK_SAY = { jelly: 'The irukandji, swimming', moon: 'The moon', coral: 'Coral', trash: 'Something the tide brought', clip: 'A paperclip' }; BTH.mk = BTH.mk || 0; BTH.mkc = BTH.mkc || 24; BTH.mks = BTH.mks || {};
  BTH.mkv = BTH.mkv || {};
  var art = function (q, ph) { var v = BTH.mkv[q] || 0; return pixVary(AURA.pix(q, BTH.mks[q] || (BTH.mks[q] = 1 + Math.floor(Math.random() * 400)), [24, 16, 32, 24, 24, 20, 24][v % 7], ph || 0), v); };
  el.innerHTML = BHEAD + '<div class="pv" id="bt-pv"><canvas></canvas></div>' +
    '<input id="bt-w" class="bw" maxlength="40" aria-label="Your words" placeholder="…" enterkeyhint="done" autocomplete="off">' +
    /* with the aura: three keys, take the last off (once something is on), the pixel maker and its art, and drawing one's own */
    (kinds ? '<div class="am sm" id="bt-st"><button id="bt-undo" class="rm" aria-label="Take the last one off" title="Take the last one off" hidden>×</button><button id="bt-mko" class="pxo" aria-label="The pixel maker" title="The pixel maker">' + AURA.pixIcon('jelly') + '</button><button id="bt-pxo" class="pxo" aria-label="Draw one" title="Draw your own">✎</button><button id="bt-ln" class="pxo" aria-label="Another line" title="Another line under the photo">❝</button><button id="bt-lno" class="pxo" aria-label="The line on or off" title="The line under the photo, on or off">⊘</button></div>' +
      '<div class="bt-mk" hidden><nav>' + MK.map(function (q, i) { return '<button data-m="' + i + '" class="' + (i === BTH.mk ? 'on' : '') + '" aria-label="' + esc(q) + '" title="' + esc(MK_SAY[q] || 'A stamp') + '">' + AURA.pixIcon(q) + '</button>'; }).join('') + '</nav><canvas id="bt-mkc" width="120" height="120" aria-label="The one to place"></canvas><span><button id="bt-mkn" aria-label="Another version" title="Another version: bold, hollow, mirrored, broken, tiled">⟳</button><button id="bt-mka" aria-label="Put it on the photo" title="Put it on the photo">+</button></span></div>'
    : '<div class="am sm" id="bt-st"><button id="bt-undo" aria-label="Undo">↶</button>' + STICKERS.map(function (t, i) { return '<button data-k="' + i + '" aria-label="Sticker ' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '<button id="bt-pxo" class="pxo" aria-label="Draw one">▦</button></div>') +
    '<div class="bt-pix" hidden><canvas id="bt-px" width="168" height="168" aria-label="Pixels"></canvas><span><button id="bt-pxc" aria-label="Clear">×</button><button id="bt-pxa" aria-label="Put it on the photo">+</button></span></div>' +
    /* print: a round key with the printer's mark, its light green while online; pressed, it gives under the finger */
    '<div class="am go2"><button id="bt-go" class="go pk" aria-label="Print" title="Print"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 12V5h14v7M9 23H6v-9a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v9h-3"/><path d="M9 19h14v9l-2.3-1.6L18.4 28 16 26.4 13.6 28l-2.3-1.6L9 28z"/></svg><i class="lt"></i><span class="vh">print</span></button>' +
    /* waiting to print again from this phone: a ring filling as the wait passes (no numbers), and the way back to novel.global meanwhile */
    '<div class="bt-wait" hidden><i class="ring" title="Printing again soon from this phone"></i><a class="wm" href="/" aria-label="novel.global" title="novel.global">' + MARK_SVG + '</a></div></div>';
  /* the pixel maker: its kinds and stamps, the chosen one swimming in its window; another, its size, and + puts it on the photo where it can be moved */
  if (kinds) { var mkw = $('.bt-mk', el), mkc = $('#bt-mkc'), dw = $('.bt-pix', el), mkRun = function () { if (!mkc.isConnected || mkw.hidden) return; var g = mkc.getContext('2d'), a0 = art(MK[BTH.mk], performance.now() / 1000); g.imageSmoothingEnabled = false; g.clearRect(0, 0, 120, 120); g.drawImage(a0, 0, 0, 120, 120); requestAnimationFrame(mkRun); };
    $('#bt-mko').addEventListener('click', function () { mkw.hidden = !mkw.hidden; dw.hidden = true; $('#bt-pxo').classList.remove('on'); this.classList.toggle('on', !mkw.hidden); if (!mkw.hidden) mkRun(); });
    $$('.bt-mk [data-m]').forEach(function (b) { b.addEventListener('click', function () { BTH.mk = +b.dataset.m; $$('.bt-mk [data-m]').forEach(function (q) { q.classList.toggle('on', q === b); }); }); });
    $('#bt-mkn').addEventListener('click', function () { var q = MK[BTH.mk]; BTH.mkv[q] = (BTH.mkv[q] || 0) + 1; BTH.mks[q] = (BTH.mks[q] || 1) + 1; });
    $('#bt-mka').addEventListener('click', function () { BTH.st.push({ img: art(MK[BTH.mk], performance.now() / 1000), x: 0.3 + Math.random() * 0.4, y: 0.3 + Math.random() * 0.4 }); paint(); });
    $('#bt-pxo').addEventListener('click', function () { mkw.hidden = true; $('#bt-mko').classList.remove('on'); });
    $('#bt-ln').addEventListener('click', function () { BTH.lineOff = false; BTH.lineK = (BTH.lineK || 0) + 1; $('#bt-lno').classList.remove('on'); paint(); });
    $('#bt-lno').addEventListener('click', function () { BTH.lineOff = !BTH.lineOff; this.classList.toggle('on', BTH.lineOff); paint(); }); }
  var cv = $('#bt-pv canvas'), pending = 0, paint = function () {
    var rm = $('#bt-undo.rm'); if (rm) rm.hidden = !BTH.st.length;
    clearTimeout(pending); pending = setTimeout(function () { if (!BTH) return; ditherLib().then(function (D) { return BTH && boothSlip(D, BTH.code).then(function (p) { if (!p) return; cv.width = p.width; cv.height = p.height; cv.getContext('2d').drawImage(p, 0, 0); crisp(); }); }); }, 120);
  };
  /* shown at a whole number of screen dots to each printer dot, so it reads as sharp as it prints */
  var crisp = function () { var dpr = window.devicePixelRatio || 1, room = Math.min(el.clientWidth - 32, 420) * dpr, k = Math.max(1, Math.floor(room / cv.width)); cv.style.width = Math.min(cv.width * k / dpr, el.clientWidth - 32) + 'px'; };
  /* a stamp is taken by a finger and put where it is let go (the nearest one to the touch, else the last placed) */
  var at = function (e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, ((e.clientY - r.top) / r.height * cv.height - BTH.lay.head) / BTH.lay.ph]; }, held = null;
  /* a touch on a stamp takes it (the page holds still for it); anywhere else the page scrolls as ever */
  var near = function (p) { var best = null, bd = 0.16; BTH.st.forEach(function (s3) { var d = Math.hypot(s3.x - p[0], (s3.y - p[1]) * BTH.lay.ph / cv.width); if (d < bd) { bd = d; best = s3; } }); return best; };
  cv.addEventListener('touchstart', function (e) { if (!BTH.st.length || !BTH.lay) return; var t = e.touches[0], p = at(t); if (near(p)) e.preventDefault(); }, { passive: false });
  cv.addEventListener('pointerdown', function (e) { if (!BTH.st.length || !BTH.lay) return; var p = at(e); if (p[1] < -0.1 || p[1] > 1.1) return;
    var best = near(p); if (!best && e.pointerType === 'touch') return; held = best || BTH.st[BTH.st.length - 1]; held.x = p[0]; held.y = Math.max(0, Math.min(1, p[1])); try { cv.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } paint(); e.preventDefault(); });
  cv.addEventListener('pointermove', function (e) { if (!held) return; var p = at(e); held.x = Math.max(0, Math.min(1, p[0])); held.y = Math.max(0, Math.min(1, p[1])); paint(); });
  cv.addEventListener('pointerup', function () { held = null; });
  $('#bt-undo').addEventListener('click', function () { if (BTH.st.length) { BTH.st.pop(); paint(); } });
  $$('#bt-st [data-k]').forEach(function (b) { b.addEventListener('click', function () { var i = +b.dataset.k; BTH.st.push(kinds ? { img: art(i), x: 0.25 + Math.random() * 0.5, y: 0.25 + Math.random() * 0.5 } : { t: STICKERS[i], x: 0.2 + Math.random() * 0.6, y: 0.2 + Math.random() * 0.6 });
    if (kinds) { BTH.seeds[i]++; tile(b, i); } paint(); }); });
  var w = $('#bt-w'); w.value = BTH.words; w.addEventListener('input', function () { BTH.words = w.value; paint(); }); w.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); w.blur(); } });
  /* print: one key. Printed a little while ago from this phone, it waits, dimmed, until it can print again (never a countdown) */
  var gb = $('#bt-go'), wt = $('.bt-wait', el), tick = function () { if (!$('#bt-go')) return; var l = boothLeft(), all = boothGap() * 60e3 || 1; gb.disabled = l > 0; gb.hidden = l > 0; wt.hidden = !(l > 0); gb.classList.toggle('online', navigator.onLine !== false);
    if (l > 0) { wt.querySelector('.ring').style.setProperty('--k', Math.round(Math.max(0, Math.min(1, 1 - l / all)) * 100) + '%'); BTH.t = setTimeout(tick, 1000); } };
  $('.wm', wt).addEventListener('click', function (e) { e.preventDefault(); clearTimeout(BTH.t); boothClose(); if (window.AURA && AURA.home) AURA.home(); });
  clearTimeout(BTH.t); tick();
  gb.addEventListener('click', function () { if (boothLeft() <= 0) boothPrint(); });
  /* the hand grid, kept with the pixel things: twelve by twelve, a touch sets a dot (or clears it) and a drag goes on doing the same; + puts it on the photo */
  var pc = $('#bt-px'), pw = $('.bt-pix', el), N = 12, Z = 14, px0 = BTH.px || (BTH.px = new Uint8Array(N * N)), pen = -1;
  var pxDraw = function () { var g = pc.getContext('2d'); g.fillStyle = '#F4F1E8'; g.fillRect(0, 0, N * Z, N * Z); for (var i = 0; i < N * N; i++) { g.fillStyle = px0[i] ? '#111' : 'rgba(23, 69, 127, .1)'; g.fillRect((i % N) * Z + 1, Math.floor(i / N) * Z + 1, Z - 2, Z - 2); } };
  var cell = function (e) { var r = pc.getBoundingClientRect(), cx = Math.floor((e.clientX - r.left) / r.width * N), cy = Math.floor((e.clientY - r.top) / r.height * N); return cx >= 0 && cy >= 0 && cx < N && cy < N ? cy * N + cx : -1; };
  pc.addEventListener('pointerdown', function (e) { var i = cell(e); if (i < 0) return; pen = px0[i] ? 0 : 1; px0[i] = pen; pxDraw(); try { pc.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } e.preventDefault(); });
  pc.addEventListener('pointermove', function (e) { if (pen < 0) return; var i = cell(e); if (i >= 0 && px0[i] !== pen) { px0[i] = pen; pxDraw(); } });
  pc.addEventListener('pointerup', function () { pen = -1; }); pc.addEventListener('pointercancel', function () { pen = -1; });
  $('#bt-pxo').addEventListener('click', function () { pw.hidden = !pw.hidden; this.classList.toggle('on', !pw.hidden); });
  $('#bt-pxc').addEventListener('click', function () { px0.fill(0); pxDraw(); });
  $('#bt-pxa').addEventListener('click', function () { var any = false, i; for (i = 0; i < N * N; i++) if (px0[i]) any = true; if (!any) return; var o = document.createElement('canvas'); o.width = o.height = N; var g = o.getContext('2d'); g.fillStyle = '#000'; for (i = 0; i < N * N; i++) if (px0[i]) g.fillRect(i % N, Math.floor(i / N), 1, 1); BTH.st.push({ img: o, x: 0.3 + Math.random() * 0.4, y: 0.3 + Math.random() * 0.4 }); paint(); });
  pxDraw();
  paint();
}
/* the receipt: the photograph in dots with its stickers, the words large, and a small code that opens the site */
/* the line under the booth's photo: the approval page's own line if it has one (a dash: none to begin with), else El Niño's line of the
   day; ❝ gives another, ⊘ takes it off or puts it back */
function boothLine() {
  if (BTH.lineOff) return ''; var cu = String((store.get('da.aura.start', {}) || {}).boothLine || '').trim();
  if (cu && !BTH.lineK) return cu === '-' ? '' : cu; return brief(0, (BTH.lineK || 0) + (cu ? -1 : 0));
}
function boothSlip(D, code, real) {
  /* the words in the style chosen on this phone, a third bigger than they were (the style's size), each size a whole number of dots */
  var st = styleNow(), Z = st.size || 1.3, W = BTH.paper, pad = Math.round(W * 0.04 * st.margin), u = W / 512, p = forPrint(BTH.im, W, D, true), mt = Math.max(10, Math.min(28, +pq().minText || 14)), fz = function (n2) { return Math.round(Math.max(n2 * Z, mt) * u); };
  var fo = function (role, px) { return TH.font(st, st.fonts[role], px, true); }, band = st.top === 'band', lh = function (n2) { return Math.round(n2 * Z * st.lead * u); };
  var words = BTH.words.trim(), c = document.createElement('canvas'), x = c.getContext('2d'); x.font = fo('head', fz(34));
  var lines = words ? wrapText(x, words, W - pad * 2) : [];
  return Promise.all([qrLib(), TH.fontsOf(st)]).then(function (got) { var Q = got[0];
    var q = null; if (Q) { try { q = Q(0, 'M'); q.addData(siteURL('n=' + code)); q.make(); } catch (e) { q = null; } }
    q = null; var qs = 0;   // the slip carries one code: the access code
    x.font = fo('body', fz(17)); var bl = boothLine() ? wrapText(x, boothLine(), W - pad * 2).slice(0, 3) : [];
    var head = Math.round((band ? 44 : 34) * u), wh = lines.length * lh(42) + (lines.length ? Math.round(16 * u) : 0) + bl.length * Math.round(fz(17) * 1.4 * st.lead) + (bl.length ? Math.round(14 * u) : 0), foot = real ? Math.max(qs, Math.round(104 * u)) + pad * 2 : pad;
    c.width = W; c.height = head + p.height + wh + foot; x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000'; x.textBaseline = 'top';
    /* the top: the mark and the name, or (band) the same reversed out of solid black */
    var hy = band ? Math.round(5 * u) : 0; if (band) { x.fillRect(0, 0, W, head - Math.round(6 * u)); x.fillStyle = '#fff'; }
    if (st.top !== 'none') { x.fillRect(pad, hy + Math.round(9 * u), Math.round(14 * u), Math.round(14 * u)); x.beginPath(); x.arc(pad + Math.round(25 * u), hy + Math.round(16 * u), Math.round(7.5 * u), 0, 7); x.fill();
    x.font = fo('small', fz(17)); x.fillText('novel.global', pad + Math.round(38 * u), hy + Math.round(8 * u)); x.font = fo('small', fz(15)); var dt = when(Date.now()); x.fillText(dt, W - pad - x.measureText(dt).width, hy + Math.round(8 * u)); }
    x.fillStyle = '#000';
    BTH.lay = { head: head, ph: p.height };
    x.drawImage(p, 0, head); x.save(); x.translate(0, head); drawStickers(x, W, p.height, '#000'); x.restore(); x.fillStyle = '#000'; x.textBaseline = 'top';
    var y = head + p.height + Math.round(14 * u); x.font = fo('head', fz(34)); lines.forEach(function (t) { x.fillText(t, pad, y); y += lh(42); });
    if (bl.length) { y += Math.round(6 * u); x.font = fo('body', fz(17)); bl.forEach(function (t) { x.fillText(t, pad, y); y += Math.round(fz(17) * 1.4 * st.lead); }); }
    /* the key: a drawn key and the three characters large, on the first print from this phone's booth only (never on a save, never again) */
    if (real) { y = c.height - foot + pad; var kx = pad, ky = y + Math.round(4 * u), kr = Math.round(11 * u); x.lineWidth = Math.max(2, Math.round(3 * u)); x.strokeStyle = '#000'; x.beginPath(); x.arc(kx + kr, ky + kr, kr, 0, 7); x.stroke();
    x.fillRect(kx + kr * 2, ky + kr - Math.round(1.5 * u), Math.round(26 * u), Math.round(3 * u)); x.fillRect(kx + kr * 2 + Math.round(16 * u), ky + kr, Math.round(3 * u), Math.round(8 * u)); x.fillRect(kx + kr * 2 + Math.round(23 * u), ky + kr, Math.round(3 * u), Math.round(6 * u));
    x.font = '700 ' + Math.round(52 * u) + 'px ui-monospace, Menlo, monospace'; x.fillText(me(), kx + Math.round(60 * u), y - Math.round(4 * u));
    x.font = fo('small', fz(16)); x.fillText('your access code for novel.global', pad, y + Math.round(58 * u));
    x.font = fo('small', fz(14)); x.fillText('accounts are made only on paper', pad, y + Math.round(58 * u) + Math.round(fz(16) * 1.35)); }
    if (q) { var n = q.getModuleCount(), ox = W - pad - qs; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(ox + j * mod, y + i * mod, mod, mod); }
    /* every dot black or white, as the printer lays it down: what is seen is what prints (the words and lines by the quality set, bolder if asked) */
    inkPass(x, W, c.height, [0, head, W, p.height]); c.grey = p.how === 'grey';
    var im2 = x.getImageData(0, 0, W, c.height), d2 = im2.data, g0 = p.how === 'grey' ? head * W * 4 : -1, g1 = (head + p.height) * W * 4; for (var k2 = 0; k2 < d2.length; k2 += 4) { if (k2 >= g0 && k2 < g1 && g0 >= 0) continue; var v2 = d2[k2] * 0.299 + d2[k2 + 1] * 0.587 + d2[k2 + 2] * 0.114 < 128 ? 0 : 255; d2[k2] = d2[k2 + 1] = d2[k2 + 2] = v2; d2[k2 + 3] = 255; } x.putImageData(im2, 0, 0);
    return c;
  });
}
/* saved, as well as or instead of a print: the photograph in full colour as large as it came (to 3200), its stamps on, and under it
   the mark, the words and the moon, on paper */
function boothHQ(btn) {
  var c = boothHQc(); if (!c) return;
  c.toBlob(function (b) { if (b) saveBlob(b, 'novel-global-' + Date.now().toString(36) + '.jpg'); }, 'image/jpeg', 0.93); beatK('booth-save');
  if (btn) { btn.classList.add('ok'); setTimeout(function () { btn.classList.remove('ok'); }, 1600); }
}
/* the full colour copy: the photograph as large as it came, stamps on, the mark, the words and the moon under it */
function boothHQc() {
  if (!BTH || !BTH.im) return null; var im = BTH.big || BTH.im, W = im.width, H = im.height, s = W / 1000, wd = BTH.words.trim(), pad = Math.round(40 * s), fh = Math.round((wd ? 190 : 120) * s);
  var c = document.createElement('canvas'); c.width = W + pad * 2; c.height = H + pad + fh; var x = c.getContext('2d');
  x.fillStyle = '#F4F1E8'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, pad, pad, W, H); x.save(); x.translate(pad, pad); drawStickers(x, W, H, '#111'); x.restore();
  var y = pad + H + Math.round(44 * s); x.fillStyle = '#111'; x.fillRect(pad, y, Math.round(26 * s), Math.round(26 * s)); x.fillStyle = '#E25C40'; x.beginPath(); x.arc(pad + Math.round(48 * s), y + Math.round(13 * s), Math.round(14 * s), 0, 7); x.fill();
  x.fillStyle = '#111'; x.textBaseline = 'middle'; x.font = '700 ' + Math.round(28 * s) + 'px "Helvetica Neue", Helvetica, Arial, sans-serif'; x.fillText('novel.global', pad + Math.round(74 * s), y + Math.round(14 * s));
  var dt = when(Date.now()); x.font = Math.round(24 * s) + 'px "Helvetica Neue", Helvetica, Arial, sans-serif'; x.fillText(dt, c.width - pad - x.measureText(dt).width, y + Math.round(14 * s));
  if (wd) { x.font = 'bold ' + Math.round(44 * s) + 'px ui-monospace, Menlo, monospace'; x.fillText(wd, pad, y + Math.round(84 * s), W); }
  return c;
}
/* the photograph kept for the site's gallery: in colour, its stickers on, as large as the server takes */
function boothPhoto() {
  var im = BTH.im, N = 1280, out = '';
  for (var k = 0; k < 4; k++) {
    var s = Math.min(1, N / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
    var x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height); drawStickers(x, c.width, c.height, '#111');
    out = c.toDataURL('image/jpeg', 0.86 - k * 0.06); if (out.length < 400e3) return out; N = Math.round(N * 0.8);
  }
  return out.length < 400e3 ? out : '';
}
/* after a print: the print is the pass (its code on the paper, never on the screen). The jellyfish a while, and the full colour copy to
   save; then the very start of the journey, the notice with it, already in */
function boothPass(el, s0, printed) {
  if (!BTH) return;   // already gone back to novel.global
  if (/^#booth/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  var hs = +((store.get('da.aura.start', {}) || {}).boothHome), t = (isFinite(hs) && hs > 0 ? hs : s0) * 1000; if (printed) store.set('da.who.pass', 1); meUsed(); if ((+store.get('da.lv', 0) || 0) < 1) store.set('da.lv', 1);
  /* the print in full colour stays, its save beside it; it waits there (never sent on by itself), and after five seconds the jellyfish's
     strand sets novel.global down beside the save, the way on */
  var hq = boothHQc(), src = hq ? hq.toDataURL('image/jpeg', 0.88) : '';
  el.classList.remove('done'); el.innerHTML = '<div class="kept" aria-label="Kept">' + (src ? '<img class="hqv" alt="" src="' + src + '">' : boothJel('sm')) + '</div>' + '<div class="am" id="bt-on">' + (BTH.im ? '<button id="bt-save" class="hq" aria-label="Save it in full colour">↓ colour</button>' : '') + '</div>' +
    /* the jellyfish comes down on a strand with the mark held under it, swaying, asking to be touched */
    '<a id="bt-ng" class="ngo" href="/" aria-label="novel.global" hidden><span class="hold">' + boothJel('tiny') + '</span><i class="strand"></i><span class="tag">' + MARK_SVG + '<b>novel.global</b></span></a>';
  var sv2 = $('#bt-save', el); if (sv2) sv2.addEventListener('click', function () { boothHQ(this); }); boothEye(el);
  var ng = $('#bt-ng', el); ng.addEventListener('click', function (e) { e.preventDefault(); clearTimeout(BTH && BTH.home); boothClose(); if (window.AURA && AURA.home && store.get('da.who.pass', 0)) AURA.home(); });
  clearTimeout(BTH.home); BTH.home = setTimeout(function () { if (ng.isConnected) { ng.hidden = false; ng.classList.add('set'); boothEye(el); } }, Math.min(5000, t));
}
function saveBlob(b, name) { var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }
function boothGap() { var g = +((store.get('da.aura.start', {}) || {}).boothGap); return isFinite(g) && g >= 0 ? g : 10; }
function boothLeft() { return Math.max(0, (+store.get('da.booth.next', 0) || 0) - Date.now()); }
function boothPrint() {
  var el = $('#booth'), id = 'b' + Date.now().toString(36), cd = BTH.code || code(id + '|' + Date.now()), orig = BTH.file;
  var gave = !store.get('da.who.given', 0); BTH.gave = gave;
  ditherLib().then(function (D) { return boothSlip(D, cd, gave); }).then(function (slipCv) {
    var lat = map.lat, lng = map.lng, words = BTH.words.trim(), photo = boothPhoto();
    /* the jellyfish over a slot, the paper fed out of it a line at a time: on the screen the print without its code (the code is on the paper alone) */
    el.innerHTML = BHEAD + '<i class="bt-top">' + boothJel() + '</i><div class="feed"><i class="mouth"></i><div class="win"><div class="pv slip"></div></div></div><p class="am"><span id="bt-pip">' + pips('sending') + '</span></p>' +
      '<div class="am" id="bt-on"><button id="bt-save" class="hq" aria-label="Save it in full colour">↓ colour</button><button id="bt-again" aria-label="Again" hidden>↺</button></div>';
    ditherLib().then(function (D) { return BTH && boothSlip(D, cd, false); }).then(function (sc) { var w = $('.pv.slip', el); if (w && sc) w.appendChild(sc); });
    $('#bt-save').addEventListener('click', function () { boothHQ(this); }); boothEye(el);
    var n = { id: id, code: cd, at: Date.now(), mine: true, booth: true, lat: +lat.toFixed(5), lng: +lng.toFixed(5), say: words, tags: [], thumb: shrink(BTH.im, 220, 0.7) };
    if (photo) PHOTOS[id] = photo; NOTES.unshift(n); saveNotes();
    var body = { type: 'booth', lat: +lat.toFixed(4), lng: +lng.toFixed(4), text: words };
    beatK('booth-print'); var payload = { stage: 'booth', kind: 'record', code: cd, body: JSON.stringify(body), lat: body.lat, lng: body.lng, dest: BTH.dest, escpos: raster(slipCv), thumb: thumbOf(slipCv) }; if (photo) payload.photo = photo;
    var pip = $('#bt-pip');
    /* done: once the printer has it (or it waits safely for a signal), a moment to see it, then straight back to novel.global */
    var home = boothClose;
    var soon = function () { if (!BTH) return; clearTimeout(BTH.home); el.classList.add('done'); BTH.home = setTimeout(function () { boothPass(el, 15, true); }, 1600); };
    /* its original photograph goes with it, for the approval page */
    fileURL(orig).then(function (u) { if (u) payload.full = u; return send(payload); }).then(function (j) { var s = j.job ? j.job.status : j.status; n.sent = { id: j.id, dest: BTH.dest, s: s }; saveNotes(); pip.innerHTML = pips(s); follow(n, pip); if (s !== 'failed') { store.set('da.aura.printed', 1); if (gave) store.set('da.who.given', 1); store.set('da.who.pass', 1); setTimeout(function () { try { proof(); } catch (er) { /* asked again later */ } }, 9000); } soon(); })
      .catch(function (e) { n.sent = { s: e.status ? 'failed' : 'outbox' }; saveNotes(); pip.innerHTML = pips(n.sent.s); if (!e.status) { delete payload.full; OUTBOX.push(payload); store.set('da.base.outbox', OUTBOX); soon(); } });
    /* the next print from this phone after a while (ten minutes unless set otherwise), so the printer stays free for everyone */
    var next = Date.now() + boothGap() * 60e3; store.set('da.booth.next', next);
    var ag = $('#bt-again'); ag.addEventListener('click', function () { clearTimeout(BTH.home); boothStart(); }); clearTimeout(BTH.t); BTH.t = setTimeout(function () { ag.hidden = false; }, next - Date.now());
  });
}
/* the poster a printer prints for itself, once it is online: PRINT FREE (the print is free, not the printer), the eye, and its booth's code drawn as a terminal draws
   one, each module a cell with its gap, inside an ASCII frame. Read by any phone's camera */
function boothPoster(dest, W) {
  W = W || 512; var u = W / 512, pad = Math.round(20 * u), url = siteURL('booth' + (dest && dest !== 'novelglobal' ? '=' + dest : ''));
  return qrLib().then(function (Q) {
    var q = Q ? Q(0, 'M') : null; if (q) { q.addData(url); q.make(); }
    var n = q ? q.getModuleCount() : 0, cell = Math.floor((W - pad * 2 - 40 * u) / (n + 6)), qs = cell * (n + 6), F = function (px, b) { return (b ? 'bold ' : '') + Math.round(px * u) + 'px ui-monospace, Menlo, monospace'; };
    var big = bigWord('PRINT').concat(bigWord('FREE')), m = document.createElement('canvas').getContext('2d'); m.font = F(30, 1);
    var bf = Math.min(30, 30 * (W - pad * 2) / m.measureText(big[0]).width / u), lh = Math.round(bf * 1.05 * u);
    var c = document.createElement('canvas'); c.width = W; c.height = Math.round(60 * u) + big.length * lh + Math.round(150 * u) + qs + Math.round(140 * u); var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000'; x.textBaseline = 'top';
    x.font = F(16); x.fillText('novel.global', pad, pad);
    var y = Math.round(60 * u); x.font = F(bf, 1);
    big.forEach(function (t, k) { var row = k < 4 ? bigWord('PRINT') : bigWord('FREE'); x.fillText(t, Math.round((W - x.measureText(row[0]).width) / 2), y); y += lh + (k === 3 ? Math.round(10 * u) : 0); });
    y += Math.round(16 * u); x.font = F(22); var ew = x.measureText(' <(   (o)   )>').width;
    EYE_ASCII.split('\n').forEach(function (t) { x.fillText(t, Math.round((W - ew) / 2), y); y += Math.round(26 * u); });
    var top = y + Math.round(30 * u), ox = Math.round((W - qs) / 2);
    x.font = F(18); var ch = x.measureText('-').width, cols = Math.floor((qs + 2 * ch) / ch);
    var rule = '+' + new Array(cols - 1).join('-') + '+'; x.fillText(rule, ox - ch, top - Math.round(22 * u)); x.fillText(rule, ox - ch, top + qs + Math.round(4 * u));
    for (var yy = top; yy < top + qs; yy += Math.round(20 * u)) { x.fillText('|', ox - ch, yy); x.fillText('|', ox + qs, yy); }
    if (q) { var g = cell >= 8 ? 1 : 0, eye = function (i, j) { return (i < 7 || i >= n - 7) && j < 7 || i < 7 && j >= n - 7; }; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (q.isDark(i, j)) { var e = eye(i, j) ? 0 : g; x.fillRect(ox + (j + 3) * cell, top + (i + 3) * cell, cell - e, cell - e); } }
    y = top + qs + Math.round(36 * u); x.font = F(20); var k = '[ (o) ]  [ ^ ]'; x.fillText(k, Math.round((W - x.measureText(k).width) / 2), y);
    x.font = F(13); var ul = url.replace(/^https?:\/\//, ''); x.fillText(ul, Math.round((W - x.measureText(ul).width) / 2), y + Math.round(40 * u));
    return c;
  });
}
/* big letters in ASCII, four rows each, as FIGlet's small font draws them */
var BIG = { P: [' ___ ', '| _ \\', '|  _/', '|_|  '], R: [' ___ ', '| _ \\', '|   /', '|_|_\\'], I: [' ___ ', '|_ _|', ' | | ', '|___|'], N: [' _  _ ', '| \\| |', '| .` |', '|_|\\_|'],
  T: [' _____ ', '|_   _|', '  | |  ', '  |_|  '], F: [' ___ ', '| __|', '| _| ', '|_|  '], E: [' ___ ', '| __|', '| _| ', '|___|'] };
function bigWord(w) { return [0, 1, 2, 3].map(function (r) { return w.split('').map(function (l) { return BIG[l][r]; }).join(''); }); }
/* the sticker for a printer: its booth's code, to stick beside it. Kept with the other downloads in SHOP */
function boothSticker(dest) {
  return qrLib().then(function (Q) {
    var S = 1200, c = document.createElement('canvas'); c.width = S; c.height = Math.round(S * 1.3); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
    x.font = '44px ui-monospace, Menlo, monospace'; EYE_ASCII.split('\n').forEach(function (t, i) { x.fillText(t, 300, 120 + i * 54); });
    if (Q) { var q = Q(0, 'M'); q.addData(siteURL('booth' + (dest && dest !== 'novelglobal' ? '=' + dest : ''))); q.make(); var n = q.getModuleCount(), m = Math.floor(860 / n), o = Math.round((S - n * m) / 2); for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(o + j * m, 400 + i * m, m, m); }
    x.font = '40px ui-monospace, Menlo, monospace'; x.fillText('[ (o) ]  [ ^ ]', 420, 1350); x.font = '52px ui-monospace, Menlo, monospace'; x.fillText('novel.global', 420, 1460);
    download(c, 'novel-global-photo-qr.png'); return c;
  });
}
/* ───────── the start: three rings drawn by hand, turning slowly as one planet. Each is a great circle at its own tilt; the whole
   turns about its axis, seen a little from above. The half of a ring behind is fainter, the half in front full. A dot rides each
   ring carrying its page, larger and brighter as it comes round to the front. Still when motion is reduced; idle when hidden ───────── */
var AURA_ON = document.documentElement.classList.contains('aura-on');
var ORB = (function () {
  var g = $('#rg'), R = 150, tiltX = -0.38, rings = [
    { ax: 0.0, inc: 1.2, r: 1.0, w: [0.010, 0.006, 0.004], ph: [0.3, 2.1, 4.0], orb: $('#o-radio'), sp: 0.21, a0: 0.4 },
    { ax: 2.1, inc: 1.05, r: 0.965, w: [0.008, 0.009, 0.003], ph: [1.7, 0.4, 2.9], orb: $('#o-wish'), sp: -0.16, a0: 2.6 },
    { ax: 4.2, inc: 0.5, r: 0.93, w: [0.012, 0.005, 0.005], ph: [5.1, 3.3, 0.9], orb: $('#o-print'), sp: 0.13, a0: 4.4 }
  ];
  /* each ring's plane: two axes u, v, from where its node lies (ax) and how far it leans (inc) */
  rings.forEach(function (k) { var c = Math.cos(k.ax), s = Math.sin(k.ax); k.u = [c, 0, s]; k.v = [-s * Math.cos(k.inc), Math.sin(k.inc), c * Math.cos(k.inc)]; });
  if (!g) return { on: function () {} };
  rings.forEach(function (k) { k.back = svg('path', { 'class': 'rb' }); k.front = svg('path', { 'class': 'rf' }); k.echo = svg('path', { 'class': 're' }); g.appendChild(k.back); g.appendChild(k.echo); g.appendChild(k.front); });
  /* a point on a ring, turned by the planet's spin (about y) and the tilt toward the eye (about x) */
  var at = function (k, th, spin, wob) {
    var rr = R * k.r * (1 + (wob ? k.w[0] * Math.sin(2 * th + k.ph[0]) + k.w[1] * Math.sin(5 * th + k.ph[1]) + k.w[2] * Math.sin(11 * th + k.ph[2]) : 0));
    var x = rr * (Math.cos(th) * k.u[0] + Math.sin(th) * k.v[0]), y = rr * (Math.cos(th) * k.u[1] + Math.sin(th) * k.v[1]), z = rr * (Math.cos(th) * k.u[2] + Math.sin(th) * k.v[2]);
    var cs = Math.cos(spin), sn = Math.sin(spin), x1 = x * cs + z * sn, z1 = -x * sn + z * cs;
    var ct = Math.cos(tiltX), st = Math.sin(tiltX), y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
    return [x1, -y2, z2];
  };
  var raf = 0, t0 = 0, last = 0, still = matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* the start's hum: quiet, one low tone for each page, nearer and brighter as its dot comes round to the front, panned where it is.
     It begins at the first touch on the paper (a browser lets no sound play before one) and stops on leaving the start */
  var hum = null, HZ = [110, 164.81, 220];
  function humStart() {
    if (hum || !(window.AudioContext || window.webkitAudioContext)) return; var c = ac(), out = c.createGain(); out.gain.value = 0; out.connect(bus(c));
    hum = { out: out, v: rings.map(function (k, i) { var o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
      o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = HZ[i]; o2.frequency.value = HZ[i] * 2.004; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); if (p) { g.connect(p); p.connect(out); } else g.connect(out); o.start(); o2.start(); return { f: f, g: g, p: p }; }) };
    out.gain.setTargetAtTime(0.55, c.currentTime, 1.8); window.__hum = 1;
  }
  function humSet(on) { if (!hum || !AC) return; if (on) ac(); hum.out.gain.setTargetAtTime(on ? 0.55 : 0, AC.currentTime, on ? 1.2 : 0.35); window.__hum = on ? 1 : 0; }
  document.addEventListener('pointerdown', function (e) { var b = document.body.classList; if (AURA_ON || b.contains('away') || b.contains('mapmode') || b.contains('booth') || (e.target.closest && e.target.closest('.orb'))) return; humStart(); });
  function frame(now) {
    raf = 0; if (!t0) t0 = now; var t = (now - t0) / 1000, spin = 0.6 + (still ? 0 : t * 2 * Math.PI / 110);
    var k2 = $('#rings').getBoundingClientRect().width / 400;
    rings.forEach(function (k, ri) {
      /* the line: a hand closes a circle a little past where it began, so it overlaps there; the echo is the pencil's second pass */
      var dF = '', dB = '', dE = '', prevF = false, prevB = false, N = 140, over = 0.16;
      for (var i = 0; i <= N; i++) {
        var th = k.ph[0] + (2 * Math.PI + over) * i / N, p = at(k, th, spin, true), xy = p[0].toFixed(1) + ' ' + p[1].toFixed(1);
        if (p[2] >= 0) { dF += (prevF ? 'L' : 'M') + xy; prevF = true; prevB = false; } else { dB += (prevB ? 'L' : 'M') + xy; prevB = true; prevF = false; }
        if (i % 2 === 0 && i < N * 0.9) { var e = at(k, th + 0.02, spin, true); dE += (i ? 'L' : 'M') + (e[0] * 1.006 + 0.6).toFixed(1) + ' ' + (e[1] * 1.006 - 0.4).toFixed(1); }
      }
      k.front.setAttribute('d', dF); k.back.setAttribute('d', dB); k.echo.setAttribute('d', dE);
      /* the dot and its page, on the line */
      var th2 = k.a0 + (still ? 0 : t * k.sp), q = at(k, th2, spin, true), depth = (q[2] / (R * k.r) + 1) / 2;
      var x = (q[0] + 200) * k2, y = (q[1] + 200) * k2;
      k.orb.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + (0.72 + 0.4 * depth).toFixed(3) + ')';
      k.orb.style.opacity = (0.5 + 0.5 * depth).toFixed(2); k.orb.style.zIndex = q[2] >= 0 ? 3 : 1;
      if (hum && AC) { var v = hum.v[ri], tt = AC.currentTime; v.g.gain.setTargetAtTime(0.006 + 0.03 * depth * depth, tt, 0.3); v.f.frequency.setTargetAtTime(260 + 1400 * depth, tt, 0.3); if (v.p) v.p.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, q[0] / 200)), tt, 0.3); }
    });
    last = now; if (!still) go();
  }
  function go() { if (document.hidden || AURA_ON || document.body.classList.contains('away') || document.body.classList.contains('mapmode') || document.body.classList.contains('booth')) { humSet(false); return; } humSet(true); if (raf) return; raf = requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', go); addEventListener('resize', function () { if (!raf) raf = requestAnimationFrame(frame); });
  return { on: function () { if (still) { if (!raf) raf = requestAnimationFrame(frame); } else go(); }, quiet: function () { humSet(false); } };
})();
function route() {
  var h = decodeURIComponent(location.hash.slice(1));
  if (/^me=/i.test(h)) { history.replaceState(null, '', location.pathname + location.search); return; }   // an old pass link: dropped (a code is typed from a print, never taken from a link)
  if (/^songs?=/i.test(h) || /^(home|keeper|twin(=test)?)$/i.test(h)) return;   // a song's link: the aura's own (aura.js); the home's own
  if (/^mix=/i.test(h)) { if (!AURA_ON) location.replace('studio' + location.search + location.hash); return; }   // the radio's song: in the aura's radio window
  if (!/^(radio|wish|shop|print|showcase|pixel|search|guide|now|booth(=[a-z0-9-]+)?|n=[A-Z0-9-]+)$/i.test(h)) { if (/^x=/i.test(h)) { if (!AURA_ON) location.replace('/' + location.hash); return; } else history.replaceState(null, '', location.pathname + location.search); return; }
  if (/^booth/i.test(h)) { if (!BTH) boothOn(h.split('=')[1]); return; }
  if (BTH) return;
  if (document.body.classList.contains('mapmode')) { mapFrom = ''; mapOn(false); }
  var from = PAGEHASH;
  if (h === 'radio') radioSheet(); else if (h === 'wish') wishSheet(); else if (h === 'shop' || h === 'print') shopSheet(); else if (h === 'showcase') showcaseSheet(); else if (h === 'pixel') { boardSheet(); BACKTO = function () { location.hash = 'print'; }; backKey(); } else if (h === 'search' || h === 'guide' || h === 'now') { guideSheet(''); if (from) BACKTO = function () { location.hash = from; }; backKey(); }
  else if (/^n=DA-/i.test(h)) {
    var c = h.slice(2).toUpperCase(); var n = NOTES.filter(function (x) { return x.code === c; })[0];
    if (n) openNote(n); else api('/stories/' + c).then(function (j) { if (j && j.story) { SHARED = []; return loadShared().then(function () { var s = SHARED.filter(function (x) { return x.code === c; })[0]; if (s) openNote(s); }); } }).catch(function () { toast(c + ' is not shown yet'); });
  }
}
addEventListener('popstate', function () { if (!peekEl.hidden && !(history.state && history.state.peek)) peek(null); });
addEventListener('hashchange', function () { if (!location.hash) { if (!sheet.hidden) close(); return; } route(); });
$$('#shot, .shot').forEach(function (inp) { inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; BACKTO = PAGE; onShot(f); setTimeout(function () { inp.value = ''; }, 1500); }); });
$('#b-search').addEventListener('click', function () { location.hash = 'guide'; });
$('#b-map').addEventListener('click', function () { mapOn(!document.body.classList.contains('mapmode')); });
$('#b-me').addEventListener('click', function () { locateMe(this); });
terrain.addEventListener('contextmenu', function (e) { e.preventDefault(); });
$('#m-add').addEventListener('change', function () { batch(this.files); this.value = ''; });
$('#b-theme').addEventListener('click', function () {
  var t = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('da.base.theme', t); } catch (e) { /* fine */ } render();
});
oled.addEventListener('click', function () { nowTick(); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) back(); if (e.key === '/' && sheet.hidden && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); location.hash = 'guide'; } });
function credit() { $('#credit').textContent = PACKS.terrain && B.credit && document.body.classList.contains('mapmode') ? B.credit : ''; }

credit(); render(); if (ORB) ORB.on();
/* the field pack after the first paint, then what is happening now */
nowTick(); setTimeout(function () { db().then(function () { oledI = 1; }); flush(); }, 700);
if (location.hash) route();
/* what the aura (aura.js) is given of the base: its engine, its stores, its print and its sound */
/* when someone last touched the page, so the studio inside it asks nothing while it is left alone */
var USED = Date.now(); ['pointerdown', 'keydown', 'wheel'].forEach(function (k) { addEventListener(k, function () { USED = Date.now(); }, { passive: true }); });
/* start again, for the whole site on this device: every page and panel stops saving, everything made here goes (saved keys, the
   boards, the kept prints and pictures, drafts in this tab, the offline copy), and the site opens fresh. Only what was fetched from
   elsewhere (sightings, tiles, weather) is kept, so the map is not downloaded again; and the farm (/farm), a book of its own with its own key */
var WIPE_KEEP = /^da\.(farm|obs|hist|tx|hg|wx|tiles|kph|partners|posts|epoch)\b/;
function wipeAll() {
  var wins = [window]; try { [].forEach.call(document.querySelectorAll('iframe'), function (f) { try { if (f.contentWindow && f.contentWindow.localStorage) wins.push(f.contentWindow); } catch (e) { /* elsewhere */ } }); } catch (e) { /* none */ }
  wins.forEach(function (w) { try { w.__wiping = true; w.Storage.prototype.setItem = function () {}; } catch (e) { /* not ours */ } });
  try { Object.keys(localStorage).forEach(function (k) { if (/^da\./.test(k) && !WIPE_KEEP.test(k)) localStorage.removeItem(k); }); } catch (e) { /* no storage */ }
  try { Object.keys(sessionStorage).forEach(function (k) { if (/^da\./.test(k)) sessionStorage.removeItem(k); }); } catch (e) { /* none */ }
  var gone = ['novelglobal', 'novelglobal-kept', 'novelglobal-research'].map(function (n) { return new Promise(function (ok) { try { var r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = function () { ok(); }; } catch (e) { ok(); } }); });
  if (window.caches) gone.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }).catch(function () {}));
  if (navigator.serviceWorker) gone.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }).catch(function () {}));
  var go = function () { location.replace(location.origin + '/'); }; Promise.all(gone).then(go, go); setTimeout(go, 2500);
}
window.NG = { siteOf: siteOf, animals: KIN, animalOf: animalOf, animalSet: animalSet, homeOpen: homeOpen, islesFind: islesFind, giftIntro: giftIntro, wipe: wipeAll, usedAt: function () { return USED; }, $: $, $$: $$, esc: esc, store: store, when: when, ll: ll, toast: toast, sureTap: sureTap, exif: exif, lib: lib, loadImg: loadImg, shrink: shrink,
  read: read, wishOptions: wishOptions, wishLines: wishLines, context: context, weather: weather, db: db, DB: function () { return DB; }, outlookNow: outlookNow, nowItems: nowItems, seasonNow: seasonNow,
  reveal: reveal, far: far, dist: dist, code: code, SIGN: SIGN, actions: actions, PHOTOS: PHOTOS, notes: function () { return NOTES; }, saveNotes: saveNotes, attend: attend,
  place: function (c) { cur = c; place(); var n = cur.note; cur = null; return n; },
  slip: slip, wav: wav, sendNote: sendNote, human: human, lite: LITE, newAC: newAC, sendMesh: sendMesh, forPrint: forPrint, pq: pq, dial: dial, pqSets: PQ_SETS, styles: stylesAll, styleBy: styleBy, styleOn: styleOn, setStyle: function (id) { store.set('da.style', id); }, styleKeep: styleKeep, styleDrop: styleDrop, printStyle: printStyle, raster: raster, inkPass: inkPass, ditherLib: ditherLib, printers: printers, prnPick: prnPick, prnWord: prnWord, printAgain: printAgain, prnSet: function (id) { store.set(prnKey(), id); }, pips: pips, waitSay: waitSay, follow: follow, download: download, pieces: function () { return PIECES.concat(PIECES_SHARED); }, boothWith: boothWith, useCode: useCode, codeLen: codeLen, proof: proof, kin: kin, mine: mine, brief: brief, me: me, setMe: setMe, mine: mine, dropMine: dropMine, meUsed: meUsed, moon: moon, moonPath: moonPath, moonTip: moonTip, moonMark: moonMark, moonsAgo: moonsAgo, moonTag: moonTag, minePiece: function (id) { return PIECES.some(function (p) { return p.id === id; }); }, dropPiece: function (id) { PIECES = PIECES.filter(function (p) { return p.id !== id; }); store.set('da.base.pieces', PIECES); },
  icons: function () { return ICONS; }, qrLib: qrLib, noteURL: noteURL, ac: ac, bus: bus, INS: INS, soundLibs: soundLibs, pixelArt: pixelArt, printReady: printReady, map: map, toneOf: toneOf, KINDS: KINDS };
window.__base = { room: function () { return AC && AC.__room; }, iruk: function (ns) { return irukandji(ns).map(function (j) { return j.ns.length; }); }, icons: function () { return ICONS; }, qrLib: qrLib, noteURL: noteURL, drone: function () { return { on: DRONE.on, voices: Object.keys(DRONE.v).length }; }, undo: function () { return UNDO.length; }, poster: boothPoster, hits: function () { return hits; }, song: function () { return SONG; }, seq: function () { return SEQ; }, wish: function () { var n = NOTES[0]; return n ? wishLines(n, read({ id: n.id, say: n.say, tags: n.tags, spId: n.sp, lat: n.lat, lng: n.lng, wx: n.wx })) : []; }, read: read, guess: guess, issueOf: issueOf, related: related, nowItems: nowItems, exif: exif, notes: function () { return NOTES; }, db: db, map: map, code: code, pixelArt: pixelArt, slip: slip, set: function (n) { cur = n; } };
})();
