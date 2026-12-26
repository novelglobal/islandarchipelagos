/* island archipelagos: three ways in (the hardware, the software, the stories), each sketched by hand as it comes into view */
(function () {
  'use strict';
  var D = document, H = D.documentElement, q = location.search, IN = /[?&]in=1/.test(q);
  var nm = /[?&]night=([01])/.exec(q); H.classList.toggle('night', nm ? nm[1] === '1' : !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches));
  var $ = function (s, r) { return (r || D).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || D).querySelectorAll(s)); };
  var NS = 'http://www.w3.org/2000/svg', GH = 'https://github.com/novelglobal/islandarchipelagos/';
  var store = { get: function (k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private */ } } };

  /* ───────── the sketches, as lines: each a list of strokes, [path, accent?] ───────── */
  function ell(cx, cy, rx, ry) { return 'M' + (cx - rx) + ' ' + cy + ' A' + rx + ' ' + ry + ' 0 1 0 ' + (cx + rx) + ' ' + cy + ' A' + rx + ' ' + ry + ' 0 1 0 ' + (cx - rx) + ' ' + cy; }
  function rect(x, y, w, h) { return 'M' + x + ' ' + y + ' h' + w + ' v' + h + ' h' + (-w) + ' Z'; }
  function poly(p) { return 'M' + p.map(function (a) { return a[0].toFixed(1) + ' ' + a[1].toFixed(1); }).join(' L'); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ───────── the story in three: a basket (make it right), two baskets joined by a rope (make it work), and the Irukandji
     spinning a web between them (make it beautiful). All in a 200 by 150 box ───────── */
  /* a rattan basket at (x, y), scale s: the rim, the body, the weave, the handle wrapped */
  function basket(o) { o = o || { x: 0, y: 0, s: 1 }; var X = function (x) { return (o.x + x * o.s).toFixed(1); }, Y = function (y) { return (o.y + y * o.s).toFixed(1); }, P = function (x, y) { return X(x) + ' ' + Y(y); };
    var s = [[ell(+X(100), +Y(54), 70 * o.s, 13 * o.s)], ['M' + P(33, 56) + ' C' + P(38, 96) + ' ' + P(50, 121) + ' ' + P(68, 128) + ' L' + P(132, 128) + ' C' + P(150, 121) + ' ' + P(162, 96) + ' ' + P(167, 56)], ['M' + P(68, 128) + ' C' + P(88, 135) + ' ' + P(112, 135) + ' ' + P(132, 128)]];
    var side = function (y) { var t = (y - 56) / 72; return [33 + 35 * Math.pow(t, 1.7), 167 - 35 * Math.pow(t, 1.7)]; };
    [74, 92, 110].forEach(function (y) { var e = side(y); s.push(['M' + P(e[0], y) + ' Q' + P(100, y + 13) + ' ' + P(e[1], y)]); });
    for (var i = 1; i < 8; i++) { var tx = 30 + 140 * i / 8, ty = 54 + 13 * Math.sqrt(Math.max(0, 1 - Math.pow((tx - 100) / 70, 2))), bx = 68 + 64 * i / 8, by = 128 + 6 * Math.sqrt(Math.max(0, 1 - Math.pow((bx - 100) / 32, 2)));
      s.push(['M' + P(tx, ty) + ' Q' + P(lerp(tx, bx, .5), (ty + by) / 2 + 2) + ' ' + P(bx, by)]); }
    s.push(['M' + P(44, 51) + ' C' + P(50, -6) + ' ' + P(150, -6) + ' ' + P(156, 51)], ['M' + P(53, 50) + ' C' + P(60, 6) + ' ' + P(140, 6) + ' ' + P(147, 50)]);
    if (o.s > .6) for (var k = 0; k < 5; k++) { var x = 74 + k * 13; s.push(['M' + P(x, 11 + Math.abs(x - 100) * .16) + ' l' + (7 * o.s).toFixed(1) + ' ' + ((9 - Math.abs(x - 100) * .03) * o.s).toFixed(1), 1]); }
    return s; }
  /* a rope along a centre line: its two edges, the twist hatched, the ends whipped in the accent */
  function ropeAlong(c, w, step) { var pts = [];
    for (var j = 0; j < c.length - 1; j++) { var a = c[j], b = c[j + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.5)); for (var k = 0; k < n; k++) pts.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } pts.push(c[c.length - 1]);
    var off = function (d) { return pts.map(function (p, i) { var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [p[0] - dy / l * d, p[1] + dx / l * d]; }); };
    var L1 = off(w), L2 = off(-w), s = [[poly(L1.filter(function (p, i) { return i % 3 === 0; }))], [poly(L2.filter(function (p, i) { return i % 3 === 0; }))]];
    for (var h = 4; h < pts.length - 4; h += step) { var A = L1[h], B = L2[Math.min(pts.length - 1, h + 2)]; s.push(['M' + A[0].toFixed(1) + ' ' + A[1].toFixed(1) + ' L' + B[0].toFixed(1) + ' ' + B[1].toFixed(1)]); }
    [2, pts.length - 8].forEach(function (h0) { for (var q = 0; q < 3; q++) { var A = L1[h0 + q * 2], B = L2[h0 + q * 2]; if (A && B) s.push(['M' + A[0].toFixed(1) + ' ' + A[1].toFixed(1) + ' L' + B[0].toFixed(1) + ' ' + B[1].toFixed(1), 1]); } });
    return s; }
  /* the two baskets, and the rope tied round both handles, slack between them */
  var BA = { x: -6, y: 54, s: .44 }, BB = { x: 106, y: 54, s: .44 }, HA = [38, 57.5], HB = [150, 57.5];
  function tie(h, from) { var p = [], r = 4.2; for (var i = 0; i <= 24; i++) { var a = from + i / 24 * Math.PI * 2.15; p.push([h[0] + Math.cos(a) * r, h[1] - r * .6 + Math.sin(a) * r]); } return p; }
  function ropeLine() { var c = [[HA[0] - 10, HA[1] + 20], [HA[0] - 3, HA[1] + 6]].concat(tie(HA, Math.PI * .6));
    var a = c[c.length - 1], e = [HB[0] - 4, HB[1] + 2];
    for (var i = 1; i < 30; i++) { var t = i / 30; c.push([lerp(lerp(a[0], 94, t), lerp(94, e[0], t), t), lerp(lerp(a[1], 100, t), lerp(100, e[1], t), t)]); }
    c = c.concat(tie(HB, Math.PI * .9)); c.push([HB[0] + 3, HB[1] + 6], [HB[0] + 10, HB[1] + 20]); return c; }
  function one() { return basket(); }
  function two() { return basket(BA).concat(basket(BB), ropeAlong(ropeLine(), 1.7, 5)); }
  /* the web, half made: held by the two handles and the rope below, never the sky. Its top is the Irukandji's four tentacles,
     reaching down from the bell, which floats clear above it. The inner turns go round, the outer ones stop part way */
  var HUB = [94, 58], LOW = [[147, 56.5], [130, 72], [94, 80], [58, 72], [41, 56.5]], TIPS = [-150, -110, -70, -30].map(function (d) { var a = d * Math.PI / 180; return [HUB[0] + Math.cos(a) * 22, HUB[1] + Math.sin(a) * 22]; });
  var BELL = [94, 15];
  function polar(a) { return [Math.atan2(a[1] - HUB[1], a[0] - HUB[0]), Math.hypot(a[0] - HUB[0], a[1] - HUB[1])]; }
  function ring(pts, r) { var q = pts.map(function (a) { var o = polar(a), rr = Math.min(r, o[1]); return [HUB[0] + Math.cos(o[0]) * rr, HUB[1] + Math.sin(o[0]) * rr]; }), d = 'M' + q[0][0].toFixed(1) + ' ' + q[0][1].toFixed(1);
    for (var k = 1; k < q.length; k++) { var a = q[k - 1], b = q[k]; d += ' Q' + lerp(HUB[0], (a[0] + b[0]) / 2, .92).toFixed(1) + ' ' + lerp(HUB[1], (a[1] + b[1]) / 2, .92).toFixed(1) + ' ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1); } return d; }
  var ALL = LOW.concat(TIPS, [LOW[0]]);
  function three() { var s = two();
    LOW.concat(TIPS).forEach(function (a) { s.push(['M' + HUB[0] + ' ' + HUB[1] + ' L' + a[0].toFixed(1) + ' ' + a[1].toFixed(1), 0, 'thin']); });
    s.push([ring(ALL, 7), 0, 'thin'], [ring([TIPS[2], TIPS[3], LOW[0], LOW[1], LOW[2]], 14), 0, 'thin'], [ring([TIPS[3], LOW[0], LOW[1]], 22), 0, 'thin']);
    return s; }
  /* the thread it is spinning now: the outer turn, carried on from where it stopped */
  var GROW = (function () { var out = [], pts = LOW.slice(2); for (var k = 0; k < pts.length - 1; k++) { var a = polar(pts[k]), b = polar(pts[k + 1]); if (b[0] - a[0] < -Math.PI) b[0] += Math.PI * 2;
    for (var j = 0; j <= 20; j++) { var t = j / 20, an = lerp(a[0], b[0], t), rr = 14 * (1 - .08 * Math.sin(t * Math.PI)); out.push([HUB[0] + Math.cos(an) * rr, HUB[1] + Math.sin(an) * rr]); } } return out; })();

  /* ───────── the Irukandji, the main one, as it swims on the banner: the box bell in one line with its shadow line, the eye in
     dots, four dots where the tentacles leave, four fine tentacles beaded at the top. Here it floats above the web it is
     making, its tentacles the web's top threads ───────── */
  var NTJ = 40, NRJ = 40, RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var noise = function (a, b, c) { return Math.sin(a * 1.7 + b * 2.3 + c) * 0.5 + Math.sin(a * 0.9 - b * 1.3 + c * 1.9) * 0.3 + Math.sin(b * 3.1 + c * 0.7) * 0.2; };
  function trace(g, pts) { g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); }
  function rgb(v) { v = String(v).trim(); var m = /^#([0-9a-f]{6})$/i.exec(v); if (!m) return '43,42,40'; var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(','); }
  /* the Irukandji as it is: a box bell, a little taller than wide, flat-topped with round shoulders and near-straight sides; warts
     of stinging cells over it, thickest along the top; faint pleats down it; two eyes low on the sides, a ring with a bright dot;
     four tentacles from the corners, thick where they leave, banded with stinging cells all the way down */
  var WART = (function () { var o = [], r = 48271; var nx = function () { r = (r * 16807) % 2147483647; return r / 2147483647; }; for (var k = 0; k < 34; k++) o.push([nx() * 2 - 1, nx()]); return o; })();
  function drawJelly(g, J, t, inkRGB, paper) {
    var S = J.s, ink = function (a) { return 'rgba(' + inkRGB + ',' + a.toFixed(3) + ')'; };
    var line = function (pts, w, a) { g.strokeStyle = ink(a); g.lineWidth = w; trace(g, pts); g.stroke(); };
    var dot = function (x, y, r, a) { g.fillStyle = ink(a); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    var p = RM.matches ? 0 : J.p, w = 7.5 * S * (1 - 0.06 * p), h = 15 * S * (1 + 0.04 * p), top = -h * 0.55, bot = top + h, ts = RM.matches ? 0 : t * 0.6, ph = J.ph * Math.PI * 2;
    g.save(); g.translate(J.x, J.y); g.lineCap = 'round'; g.lineJoin = 'round';
    /* the outline: from the lower left corner up, over the flat top, and down; the lip a shallow wave */
    var half = function (u) { var y = bot - u * h, sh = Math.max(0, (u - 0.7) / 0.3), x = w * (1 - 0.07 * u) * (1 - 0.42 * (1 - Math.sqrt(Math.max(0, 1 - sh * sh)))); return [x, y]; }, B = [];
    for (var k = 0; k <= 24; k++) { var q = half(k / 24); B.push([-q[0], q[1]]); }
    for (var k2 = 24; k2 >= 0; k2--) { var q2 = half(k2 / 24); B.push([q2[0], q2[1]]); }
    for (var m = 1; m < 12; m++) { var xm = w - 2 * w * m / 12; B.push([xm, bot + Math.sin(m * Math.PI / 2) * 0.35 * S]); } B.push(B[0]);
    /* the four tentacles, from the corners: the two at the sides, the two behind showing nearer the middle */
    var CX = [-0.95, -0.3, 0.3, 0.95];
    for (var i = 0; i < 4; i++) {
      var rx = CX[i] * w, pts = [], tip = J.tips ? [J.tips[i][0] - J.x, J.tips[i][1] - J.y] : [rx * 1.4, bot + h * 2.2];
      for (var jj = 0; jj < NTJ; jj++) { var s = jj / (NTJ - 1), sw = Math.sin(s * Math.PI);
        pts.push([lerp(rx, tip[0], s) + (noise(i * 3.3, s * 2.2, ts * 0.8) * h * 0.12 + Math.sin(ph - s * 4.5 + i) * h * 0.04) * sw, lerp(bot - 0.5, tip[1], s) + noise(i * 7.1, s * 3, ts * 0.6) * h * 0.04 * sw]); }
      var back = i === 1 || i === 2;
      line(pts.slice(0, 7), 1.5 * S, back ? 0.45 : 0.7); line(pts, 0.75, back ? 0.5 : 0.75);
      for (var b = 6; b < NTJ - 1; b += 2) dot(pts[b][0], pts[b][1], (b % 4 === 0 ? 0.62 : 0.42) * Math.sqrt(S), back ? 0.4 : 0.6);
    }
    /* the bell over them: paper behind it so the web shows through only as a ghost, then its line and its shadow line */
    g.fillStyle = paper; trace(g, B); g.fill(); g.fillStyle = ink(0.05); g.fill();
    line(B, 1.05 * Math.sqrt(S), 0.92); line(B.map(function (q) { return [q[0] + 0.8, q[1] + 0.6]; }), 0.35, 0.2);
    /* faint pleats */
    [-0.42, -0.08, 0.26].forEach(function (f, n) { line([[f * w, top + h * 0.16], [f * w + 0.4 * S, top + h * 0.55], [f * w - 0.2 * S, bot - h * 0.1]], 0.4, 0.22); });
    /* the warts: a crowd along the top edge, a scatter below */
    for (var e = 0; e <= 16; e++) { var xe = -w * 0.92 + 2 * w * 0.92 * e / 16, ye = top + h * 0.075 + Math.pow(Math.abs(xe) / w, 4) * h * 0.2; dot(xe, ye, 0.42 * Math.sqrt(S), 0.55); }
    WART.forEach(function (o) { var y = top + h * (0.12 + o[1] * 0.78), x = o[0] * w * 0.84 * (1 - 0.05 * (bot - y) / h); dot(x, y, 0.32 * Math.sqrt(S), 0.42); });
    /* the two eyes, low on the sides, each a ring with a bright dot in it */
    var blink = Math.min(1, Math.abs(((t + 2.2) % 8.3) - 0.14) / 0.14);
    [-0.5, 0.5].forEach(function (f) { var ex = f * w, ey = bot - h * 0.2, er = w * 0.15; g.strokeStyle = ink(0.6); g.lineWidth = 0.5; g.beginPath(); g.ellipse(ex, ey, er, er * (0.3 + 0.7 * blink), 0, 0, 7); g.stroke(); dot(ex, ey, er * 0.42 * Math.max(0.3, blink), 0.85); });
    g.restore();
  }
  /* one loop for every spinner on the page: the bell holds its place and breathes, the outer thread grows, holds, fades, again */
  var SPIN = [], LAST = 0, GO = 0, RUN = 7, HOLD = 2.5, FADE = 1.2;
  /* drawn only while one is on the screen: scrolled away, the loop stops and the phone rests */
  var inView = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { SPIN.forEach(function (o) { if (o.cv === e.target) o.off = !e.isIntersecting; }); }); go(); }) : null;
  function go() { if (!GO && SPIN.some(function (o) { return !o.off; })) { LAST = 0; GO = requestAnimationFrame(frame); } }
  function spinner(host) { var cv = D.createElement('canvas'); cv.className = 'spin'; cv.setAttribute('aria-hidden', 'true'); host.appendChild(cv);
    SPIN.push({ cv: cv, t0: performance.now() / 1000, J: { x: BELL[0], y: BELL[1], a: -Math.PI / 2, ph: Math.random(), p: 0, vx: 0, vy: 0, s: 1.1, tips: TIPS } }); if (inView) inView.observe(cv); go(); }
  function frame(ms) { GO = 0; var now = ms / 1000, dt = Math.min(0.05, LAST ? now - LAST : 0.016); LAST = now;
    SPIN = SPIN.filter(function (o) { return o.cv.isConnected; });
    var cs = getComputedStyle(H), inkC = rgb(cs.getPropertyValue('--ink')), acc = cs.getPropertyValue('--acc').trim() || '#E07A57', paper = cs.getPropertyValue('--card').trim() || '#FBFAF7';
    SPIN.forEach(function (o) { if (o.off) return; var cv = o.cv, W = cv.clientWidth, Hh = cv.clientHeight; if (!W || !Hh) return; var dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
      var k = Math.min(W / 200, Hh / 150), ox = (W - 200 * k) / 2, oy = (Hh - 150 * k) / 2, g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh); g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
      var age = RM.matches ? RUN : (now - o.t0) % (RUN + HOLD + FADE), f = Math.min(1, age / RUN), al = age > RUN + HOLD ? 1 - (age - RUN - HOLD) / FADE : 1, n = Math.max(1, Math.round(f * (GROW.length - 1)));
      g.globalAlpha = Math.max(0, al); g.strokeStyle = acc; g.lineWidth = .8; g.lineCap = 'round'; g.lineJoin = 'round'; trace(g, GROW.slice(0, n + 1)); g.stroke(); g.globalAlpha = 1;
      var J = o.J; J.ph += dt / 3.2; var c = J.ph % 1; J.p = c < 0.28 ? Math.sin(c / 0.28 * Math.PI / 2) : Math.cos((c - 0.28) / 0.72 * Math.PI / 2);
      drawJelly(g, J, now, inkC, paper); });
    GO = SPIN.some(function (o) { return !o.off; }) ? requestAnimationFrame(frame) : 0; }

  var SKETCH = { basket: one, rope: two, web: three };

  var seed = 7;
  function paint(host, strokes, box, extra) { host.innerHTML = ''; var svg = D.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', box); svg.setAttribute('class', 'sk'); svg.setAttribute('aria-hidden', 'true'); host.appendChild(svg);
    var rc = window.rough ? rough.svg(svg) : null, all = [];
    strokes.forEach(function (st, i) { var g;
      if (st[2] === 'pins' || !rc) { g = D.createElementNS(NS, 'path'); g.setAttribute('d', st[0]); if (st[2] === 'pins') { g.setAttribute('stroke-dasharray', '1.2 2.4'); g.style.strokeWidth = '3'; } }
      else g = rc.path(st[0], { roughness: .9, bowing: .7, strokeWidth: 1.15, seed: seed + i, preserveVertices: true });
      if (st[1]) g.setAttribute('class', 'ac'); else if (st[2] === 'thin') g.setAttribute('class', 'th'); svg.appendChild(g); all.push([g, i / strokes.length]); });
    if (extra) extra(svg, all);
    all.forEach(function (p) { var ps = p[0].tagName === 'path' ? [p[0]] : $$('path', p[0]); ps.forEach(function (el) { if (el.getAttribute('stroke-dasharray')) { el.style.opacity = 0; el.style.transition = 'opacity .8s ease ' + (.6 + p[1]).toFixed(2) + 's'; requestAnimationFrame(function () { requestAnimationFrame(function () { el.style.opacity = 1; }); }); return; }
      var l = 0; try { l = el.getTotalLength(); } catch (e) { /* not drawn */ } if (!l) return; el.style.setProperty('--l', Math.ceil(l + 2)); el.style.setProperty('--d', (p[1] * 1.1).toFixed(2) + 's'); el.classList.add('draw'); }); }); }
  function sketch(host) { var k = host.dataset.sk, f = SKETCH[k]; if (!f) return; paint(host, f(), '0 0 200 150'); if (k === 'web') spinner(host); }

  /* ───────── the plates ───────── */
  /* the plates: the parts the ghost's bench joins (spec/parts, as parts.js), one list for both, each with its own drawing */
  var PARTS = window.PARTS || [], PART = {}; PARTS.forEach(function (p) { PART[p.id] = p; });
  var TABS = { printers: ['printer'], pi: ['pi'], power: ['power', 'solar', 'battery', 'charger', 'converter'] }, PLATES = {};
  Object.keys(TABS).forEach(function (t) { PLATES[t] = PARTS.filter(function (p) { return TABS[t].indexOf(p.kind) >= 0; }); });
  var HOVER = { printers: 'USB, ESC/POS', pi: 'Raspberry Pi', power: 'From the parts list' };
  function plates(tab) { var box = $('#plates'); box.innerHTML = ''; box.scrollLeft = 0;
    $$('.tabs [data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); });
    PLATES[tab].forEach(function (p, i) { var f = D.createElement('figure'); f.className = 'plate' + (took(tab, p.id) ? ' took' : ''); f.title = p.about || HOVER[tab]; f.dataset.take = tab; f.dataset.pn = p.id; if (GHOST) { f.tabIndex = 0; f.setAttribute('role', 'button'); f.setAttribute('aria-pressed', String(took(tab, p.id))); } var pic = D.createElement('div'); pic.className = 'pic'; f.appendChild(pic);
      if (p.photo) { var im = D.createElement('img'); im.src = p.photo; im.alt = p.name; im.loading = 'lazy'; pic.appendChild(im); } else { seed = 11 + i * 5; paint(pic, p.draw || [], '0 0 120 90'); }
      var c = D.createElement('figcaption'); c.innerHTML = '<span class="n"></span><span class="m mono"></span>'; c.firstChild.textContent = p.name; c.lastChild.textContent = p.sub || ''; f.appendChild(c);
      if (p.tested) { var t = D.createElement('span'); t.className = 't mono'; t.textContent = 'TESTED'; f.appendChild(t); } box.appendChild(f); }); }
  $$('.tabs [data-tab]').forEach(function (b) { b.addEventListener('click', function () { plates(b.dataset.tab); }); });

  /* ───────── the files: everything for a complete build ───────── */
  var FILES = [['ISLAND OS', 'IMG', 'releases/latest'], ['IMAGER LIST', 'JSON', 'releases/latest/download/os-list.json', 1], ['SOURCE', 'ZIP', 'archive/refs/heads/main.zip', 1], ['ISLAND', 'GO', 'tree/main/kit/island'], ['IMAGE', 'PI-GEN', 'tree/main/kit/image'], ['RECEIVER', 'PY', 'tree/main/web/receiver'], ['ENGINE', 'GO', 'tree/main/engine'], ['SPEC', 'JSON', 'tree/main/spec'], ['SITE', 'JS', 'tree/main/web'], ['PARTS', 'TXT', 'build-a-solar-printer.txt', 2]];
  /* LIST: the imager list's link, copied, to give Raspberry Pi Imager (its Content Repository): the island OS then on its list, Wi-Fi set in the imager */
  var ol = $('#oslist'); if (ol) ol.addEventListener('click', function () { var u = GH + 'releases/latest/download/os-list.json', t = ol.textContent; (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { ol.textContent = '✓'; }, function () { prompt('', u); }).then(function () { setTimeout(function () { ol.textContent = t; }, 1400); }); });
  $('#files').innerHTML = FILES.map(function (f) { var href = f[3] === 2 ? f[2] : GH + f[2]; return '<li><a href="' + href + '"' + (f[3] === 2 ? ' download' : ' target="_blank" rel="noopener"') + '><span>' + f[0] + '</span><span class="kd">' + f[1] + '</span><span>' + (f[3] ? '↓' : '↗') + '</span></a></li>'; }).join('');

  /* the builder: inside novel.global it opens in this same sheet, so the back key comes home */
  $$('[data-bench]').forEach(function (a) { a.href = 'bench?' + (IN ? 'in=1&' : '') + 'm=' + a.dataset.bench + (a.dataset.s ? '&s=' + a.dataset.s : '') + (nm ? '&night=' + nm[1] : '') + '#b'; });

  /* ───────── the starts, half built: a receipt, a phone page, a game, some code, each with its gaps marked ───────── */
  var ZIG = 'M22 6 L78 6 L78 96' + ' l-4 4 l-4 -4'.repeat(7) + ' Z', HILL = function (x, y, w, h) { return 'M' + x + ' ' + (y + h) + ' l' + w * .32 + ' ' + (-h * .45) + ' l' + w * .2 + ' ' + h * .25 + ' l' + w * .2 + ' ' + (-h * .35) + ' l' + w * .28 + ' ' + h * .55; };
  var BASE = {
    receipt: [[[ZIG], [rect(30, 22, 40, 20)], [HILL(30, 22, 40, 20)], ['M30 56 h40'], ['M30 62 h40'], ['M30 68 h24'], [ell(36, 82, 5, 5)], [rect(55, 76, 12, 12), 1], ['M57 78 h3 v3 h-3 Z M62 83 h3 v3 h-3 Z', 1]], [[50, 16, 'TITLE HERE'], [50, 51, 'PLACE WORDS HERE']]],
    phone: [[['M21 6 Q21 2 25 2 L75 2 Q79 2 79 6 L79 104 Q79 108 75 108 L25 108 Q21 108 21 104 Z'], ['M45 6.5 h10'], [rect(28, 12, 44, 24)], [HILL(28, 12, 44, 24)], ['M29 52 h42'], ['M29 58 h30'], [rect(34, 70, 32, 11), 1], [ell(50, 95, 4, 4)]], [[50, 46, 'PLACE COPY HERE'], [50, 77.5, 'PRINT', 1]]],
    game: [[[ZIG], ['M30 24 h40'], ['M30 30 h30'], [rect(33, 42, 14, 14)], [rect(53, 42, 14, 14)], [rect(44, 68, 12, 12), 1], [ell(47.5, 71.5, .8, .8), 1], [ell(52.5, 76.5, .8, .8), 1]], [[50, 16, 'YOUR GAME'], [40, 51.5, 'A'], [60, 51.5, 'B']]],
    code: [[[rect(14, 20, 72, 70)], ['M14 29 h72'], [ell(19.5, 24.5, 1.4, 1.4)], [ell(24.5, 24.5, 1.4, 1.4)], [ell(29.5, 24.5, 1.4, 1.4)], ['M33 42 Q27 42 28 49 Q29 55 24 55 Q29 55 28 61 Q27 68 33 68'], ['M67 42 Q73 42 72 49 Q71 55 76 55 Q71 55 72 61 Q73 68 67 68'], ['M42 62 h16', 1]], [[50, 56.5, 'CODE HERE']]]
  };
  function baseSketch(host) { var b = BASE[host.dataset.base]; if (!b) return; seed = 29;
    paint(host, b[0], '0 0 100 110', function (svg) { b[1].forEach(function (t, i) { var x = D.createElementNS(NS, 'text'); x.setAttribute('x', t[0]); x.setAttribute('y', t[1]); x.setAttribute('text-anchor', 'middle'); if (t[3]) x.setAttribute('class', 'ac'); x.textContent = t[2];
      x.style.opacity = 0; x.style.transition = 'opacity .6s ease ' + (.5 + i * .25) + 's'; svg.appendChild(x); requestAnimationFrame(function () { requestAnimationFrame(function () { x.style.opacity = 1; }); }); }); }); }

  /* ───────── projects: each holds every part at once (receipt, phone page, game, code), kept in the builder's own two stores.
     Three at most. Switching puts the open one away and takes the other out ───────── */
  var BK = ['da.bench.v2', 'da.bench.plus.v2'], PJ = 'da.archi.projects', MAXP = 3;
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* private */ } } };
  function pj() { var o = null; try { o = JSON.parse(ls.get(PJ) || 'null'); } catch (e) { o = null; } if (!o || !o.ids || !o.ids.length) o = { on: 1, ids: [1], next: 2 }; return o; }
  function pjSave(o) { ls.set(PJ, JSON.stringify(o)); }
  function away(id) { ls.set('da.archi.p' + id, JSON.stringify(BK.map(function (k) { return ls.get(k); }))); }
  function out(id) { var v = []; try { v = JSON.parse(ls.get('da.archi.p' + id) || '[]') || []; } catch (e) { v = []; } BK.forEach(function (k, i) { ls.set(k, v[i] == null ? null : v[i]); }); }
  function parts(id, o) { var v = id === o.on ? BK.map(function (k) { return ls.get(k); }) : (function () { try { return JSON.parse(ls.get('da.archi.p' + id) || '[]') || []; } catch (e) { return []; } })(), b = {}, p = {};
    try { b = JSON.parse(v[0] || '{}') || {}; } catch (e) { b = {}; } try { p = JSON.parse(v[1] || '{}') || {}; } catch (e) { p = {}; }
    var full = function (x) { return !!x && JSON.stringify(x).length > 40; };
    return { slip: Object.keys(b.builds || {}).some(function (k) { return (b.builds[k] || []).length; }), page: full(p.page), game: full(p.game), live: !!(p.live && String(p.live.src || '').trim()) }; }
  function projs() { var o = pj(), host = $('#projs'); if (!host) return;
    host.innerHTML = o.ids.map(function (id, n) { var pt = parts(id, o); return '<button type="button" data-pj="' + id + '" aria-pressed="' + (id === o.on) + '" title="Project ' + (n + 1) + '">' + (n + 1) +
      '<span class="pt">' + ['slip', 'page', 'game', 'live'].map(function (k) { return '<i' + (pt[k] ? ' class="on"' : '') + '></i>'; }).join('') + '</span>' + (o.ids.length > 1 && id === o.on ? '<span class="x" data-px="' + id + '" title="Delete">×</span>' : '') + '</button>'; }).join('') +
      (o.ids.length < MAXP ? '<button type="button" data-pj="new" title="New project">+ NEW</button>' : '');
    var pt = parts(o.on, o); $$('[data-part]').forEach(function (a) { a.classList.toggle('made', !!pt[a.dataset.part]); }); }
  D.addEventListener('click', function (e) { var b = e.target.closest('[data-px],[data-pj]'); if (!b) return; var o = pj();
    if (b.dataset.px) { if (!confirm('Delete project ' + (o.ids.indexOf(+b.dataset.px) + 1) + '?')) return; var gone = +b.dataset.px; o.ids = o.ids.filter(function (i) { return i !== gone; }); ls.set('da.archi.p' + gone, null); o.on = o.ids[0]; out(o.on); pjSave(o); projs(); return; }
    var to = b.dataset.pj === 'new' ? 0 : +b.dataset.pj; if (to === o.on) return; away(o.on);
    if (!to) { if (o.ids.length >= MAXP) return; to = o.next++; o.ids.push(to); }
    o.on = to; out(to); pjSave(o); projs(); });

  /* the nine starters, each opening in CODE ready to change */
  var STARTS = [['ghost', 'GHOST CAPTURE'], ['armband', 'ARMBAND'], ['quest', 'TEXT GAME'], ['comic', 'COMICS'], ['memo', 'SPEECH PRINT'], ['pobox', 'PO BOX'], ['album', 'PHOTO SEND'], ['link', 'LINK PLAY'], ['sky', 'ASTRONOMY']];
  $('#starts').innerHTML = STARTS.map(function (t) { return '<a href="bench?' + (IN ? 'in=1&' : '') + 'm=live&t=' + t[0] + (nm ? '&night=' + nm[1] : '') + '#b">' + t[1] + '</a>'; }).join('');

  /* ───────── GHOST: one switch turns the page and the mode ghost. Kept on this phone (da.ghost.on), or opened by ?ghost=1.
     A ghost island is an island with no printer, printed on its twin; private to its key. START makes one; its parts are
     the tray's (da.ghost.build) until the bench keeps them with it ───────── */
  var gs = { get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private */ } } };
  var gq = /[?&]ghost=([01])/.exec(q); if (gq) gs.set('da.ghost.on', gq[1] === '1');
  var GHOST = !!gs.get('da.ghost.on', false), ISL = null, ISL_AT = 0, GB = gs.get('da.ghost.build', null) || {};
  var idOf = function (n) { if (!n || PART[n]) return n || null; var m = PARTS.filter(function (p) { return String(p.name).toUpperCase() === String(n).toUpperCase(); })[0]; return m ? m.id : null; };
  GB = { printers: idOf(GB.printers), pi: idOf(GB.pi), power: (Array.isArray(GB.power) ? GB.power : []).map(idOf).filter(Boolean) };
  var GW = { hardware: 'Pick the parts. Nothing to buy.', software: 'Flash a ghost SD. Nothing to download.', stories: 'Build cards for your ghost island.' };
  function took(tab, n) { var v = GB[tab]; return Array.isArray(v) ? v.indexOf(n) >= 0 : v === n; }
  function key() { var k = gs.get('da.hm.key', ''); return /^[A-Za-z0-9_-]{16,64}$/.test(k) ? k : ''; }
  var top = function (u) { try { (window.top || window).location.href = u; } catch (e) { location.href = u; } };
  /* the ghost's twin: in the home's sheet it opens in the sheet (back comes back here); on its own page, as a page */
  var twinGo = function () { var inn = /[?&]in=1/.test(location.search) && window.top !== window, nt = /[?&]night=([01])/.exec(location.search); if (inn) location.href = '/twin?in=1' + (nt ? '&night=' + nt[1] : '') + '#bench'; else top('/#twin'); };
  function tray() { var t = $('#tray'); if (!t) return; t.hidden = !GHOST;
    var nm = function (v) { return (Array.isArray(v) ? v : v ? [v] : []).map(function (id) { return PART[id] ? PART[id].name : id; }).join(' + '); };
    t.innerHTML = [['printers', 'PRINTER'], ['pi', 'PI'], ['power', 'POWER']].map(function (x) { var s = nm(GB[x[0]]);
      return '<span class="' + (s ? 'on' : '') + '">' + x[1] + '<b></b></span>'; }).join('');
    $$('span b', t).forEach(function (b, i) { var v = GB[['printers', 'pi', 'power'][i]]; b.textContent = nm(v) || '—'; }); }
  /* the ghost's key, said: none (a name and START), a ghost (its name and OPEN), or a real island's (a TEST ghost is a later stage) */
  function gkey() { var k = key(), boxes = $$('[data-gkey]');
    var say = function (h) { boxes.forEach(function (b) { b.innerHTML = h; }); };
    if (!k) { say('<input name="gn" maxlength="40" autocomplete="off" placeholder="NAME" aria-label="The ghost island’s name"><button type="button" class="act mono" data-gstart>START</button><span class="say mono" data-gsay></span>'); return; }
    if (!ISL || Date.now() - ISL_AT > 60e3) { say('<span class="say mono">· · ·</span>');
      /* only a key the site turns away is forgotten; no signal or a busy site keeps it, and asks again soon */
      fetch('/api/island', { headers: { authorization: 'Bearer ' + k } }).then(function (r) { return r.status === 401 ? { none: 1 } : r.ok ? r.json() : { off: 1 }; }).then(function (j) { ISL = j.none ? { none: true } : j.off ? { off: true } : { ghost: !!j.ghost, name: j.name || j.id }; ISL_AT = j.off ? Date.now() - 50e3 : Date.now(); gkey(); }, function () { ISL = { off: true }; ISL_AT = Date.now() - 50e3; gkey(); }); return; }
    if (ISL.none) { gs.set('da.hm.key', ''); ISL = null; return gkey(); }
    if (ISL.off) { say('<span class="say mono" title="No answer from novel.global: the key is kept">OFFLINE</span><button type="button" class="act mono" data-gopen>OPEN</button>'); return; }
    var nm = String(ISL.name || '').toUpperCase(), e = D.createElement('b'); e.textContent = nm;
    if (ISL.ghost) say('<span class="say mono">● ' + e.innerHTML + '</span><button type="button" class="act mono" data-gopen>OPEN</button>');
    else say('<span class="say mono">' + e.innerHTML + '</span><a class="act mono" href="/#keeper" target="_top" title="A ghost beside this island, for testing: on its home">TEST</a>'); }
  function ghostDraw() { H.classList.toggle('ghost', GHOST); $('#gsw').setAttribute('aria-checked', String(GHOST)); $('#gbox').hidden = !GHOST;
    $$('.way').forEach(function (w) { if (w.dataset.r == null) w.dataset.r = w.title; w.title = GHOST ? GW[w.dataset.go] : w.dataset.r; });
    $$('.hd > div[title]').forEach(function (p) { var s = p.closest('section'); if (p.dataset.r == null) p.dataset.r = p.title; p.title = GHOST && s ? GW[s.id] : p.dataset.r; });
    tray(); if (GHOST) gkey(); if (!$('#hardware').hidden) plates(($('.tabs [aria-selected="true"]') || { dataset: { tab: 'printers' } }).dataset.tab); }
  $('#gsw').addEventListener('click', function () { GHOST = !GHOST; gs.set('da.ghost.on', GHOST); ghostDraw(); });
  D.addEventListener('click', function (e) {
    var p = GHOST && e.target.closest('.plate[data-take]'); if (p) { var t = p.dataset.take, n = p.dataset.pn;
      if (t === 'power') { var a = Array.isArray(GB.power) ? GB.power.slice() : [], i = a.indexOf(n); if (i >= 0) a.splice(i, 1); else a.push(n); GB.power = a.slice(0, 6); }
      else GB[t] = GB[t] === n ? null : n;
      gs.set('da.ghost.build', GB); p.classList.toggle('took', took(t, n)); p.setAttribute('aria-pressed', String(took(t, n))); tray(); return; }
    if (e.target.closest('[data-gup]')) { $('div.ghost').scrollIntoView({ behavior: 'smooth', block: 'center' }); var i0 = $('[data-gkey] input'); if (i0) i0.focus({ preventScroll: true }); return; }
    if (e.target.closest('[data-gopen]')) { twinGo(); return; }
    var st = e.target.closest('[data-gstart]'); if (st) { var box = st.closest('[data-gkey]'), nm = ($('input', box).value || '').trim(), sy = $('[data-gsay]', box);
      st.disabled = true; sy.textContent = '· · ·';
      fetch('/api/ghost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: nm || 'ghost', paper: PART[GB.printers] && PART[GB.printers].paper === 58 ? '58' : '80' }) })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); })
        .then(function (o) { if (o.s === 201 && o.j.key) { gs.set('da.hm.key', o.j.key); gs.set('da.ghost.id', o.j.id); gs.set('da.twin.born', o.j.id); twinGo(); return; }
          sy.textContent = o.s === 202 ? 'FULL' : o.s === 403 ? 'CLOSED' : o.s === 429 ? 'WAIT' : 'AGAIN'; sy.title = { 202: 'Every ghost place is taken', 403: 'Ghost islands are closed for now', 429: 'Too many ghosts started from here: try again later' }[o.s] || ''; st.disabled = false; },
          function () { sy.textContent = 'OFFLINE'; st.disabled = false; }); } });
  D.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.plate[data-take]')) { e.preventDefault(); e.target.click(); }
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-gkey] input')) { var b = $('[data-gstart]', e.target.closest('[data-gkey]')); if (b) b.click(); } });

  /* ───────── the three ways ───────── */
  var WAYS = ['hardware', 'software', 'stories'];
  /* one page: every way is there at once, each sketched by hand as it comes into view; a way's card scrolls down to it */
  function drawIn(h) { if (h.dataset.drawn) return; h.dataset.drawn = '1'; if (h.dataset.base != null) { baseSketch(h); return; } var sec = h.closest('section') || D.body; seed = 3 + $$('[data-sk]', sec).indexOf(h); sketch(h); }
  var seen = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { seen.unobserve(e.target); drawIn(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' }) : null;
  $$('[data-sk], [data-base]').forEach(function (h) { if (seen) seen.observe(h); else drawIn(h); });
  plates('printers'); projs();
  function show(id, still) { if (WAYS.indexOf(id) < 0) id = '';
    history.replaceState(null, '', location.pathname + location.search + '#' + (id || 'a'));
    var on = id && $('#' + id); if (on && !still) { $$('[data-sk], [data-base]', on).forEach(drawIn); on.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); } else if (!id && !still) scrollTo({ top: 0, behavior: 'smooth' }); }
  $$('[data-go]').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.go); }); });
  (function () { var h = location.hash.slice(1); if (WAYS.indexOf(h) >= 0) { var on = $('#' + h); $$('[data-sk], [data-base]', on).forEach(drawIn); requestAnimationFrame(function () { on.scrollIntoView({ block: 'start' }); }); } })(); ghostDraw();
  /* opened again from the front page: back to the start */
  addEventListener('hashchange', function () { var g = !!gs.get('da.ghost.on', false); if (g !== GHOST) { GHOST = g; ghostDraw(); } show(location.hash.slice(1), !location.hash || location.hash === '#a'); });
  addEventListener('pageshow', function (e) { if (e.persisted) projs(); });
})();
/* the plate: the archipelagos card's face, painted again when the page's width changes */
(function () { var cv = document.querySelector('#face canvas'), w = 0; if (!cv || !window.CARDART) return;
  var go = function () { if (cv.clientWidth && cv.clientWidth !== w && CARDART.plate(cv, 61)) w = cv.clientWidth; }; go(); var t = 0;
  addEventListener('resize', function () { clearTimeout(t); t = setTimeout(go, 200); }); if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); })();
